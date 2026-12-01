"""Collect public Shorts metadata; ingredient review/import is a separate step."""
import json
import re
import urllib.request
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'data/source'

def walk(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk(child)

def initial(text):
    return json.loads(re.search(r'var ytInitialData = (.*?);</script>', text).group(1))

def save(name, value):
    (SOURCE / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf8')

def fetch(url, body=None):
    request = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
        headers={'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode('utf8')

def details(entry):
    try:
        html = fetch('https://www.youtube.com/watch?v=' + entry['videoId'])
        player = json.loads(re.search(r'var ytInitialPlayerResponse = (.*?);</script>', html).group(1))
        if player['videoDetails']['channelId'] != 'UCA_HPCVwiZZNKqQpVJWEhxA':
            raise ValueError('Unexpected creator channel')
        data = initial(html)
        context = json.loads(re.search(r'"INNERTUBE_CONTEXT":(\{.*?\}),"INNERTUBE_CONTEXT_CLIENT_NAME"', html).group(1))
        section = next(x['itemSectionRenderer'] for x in walk(data) if x.get('itemSectionRenderer', {}).get('targetId') == 'comments-section')
        token = next(x['continuationCommand']['token'] for x in walk(section) if 'continuationCommand' in x)
        comments = json.loads(fetch('https://www.youtube.com/youtubei/v1/next', {'context': context, 'continuation': token}))
        creator_comments = []
        for item in walk(comments):
            comment = item.get('commentEntityPayload')
            if comment and comment.get('author', {}).get('channelId') == player['videoDetails']['channelId']:
                creator_comments.append({'commentId': comment['properties']['commentId'], 'text': comment['properties']['content']['content']})
        return {**entry, 'sourceName': player['videoDetails'].get('author'), 'description': player['videoDetails'].get('shortDescription'), 'creatorComments': creator_comments, 'checkedOn': '2026-12-01'}
    except Exception as error:
        return {**entry, 'fetchError': str(error)}

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--fetch', action='store_true')
    parser.add_argument('--limit', type=int, default=48)
    parser.add_argument('--all-pages', action='store_true')
    args = parser.parse_args()
    page_path = SOURCE / 'chuchu-channel-page.html'
    html = page_path.read_text(encoding='utf8') if page_path.exists() else fetch('https://www.youtube.com/@chuchu_cook/shorts')
    data = initial(html)
    videos = {}
    seen_tokens = set()
    while True:
        for item in walk(data):
            renderer = item.get('shortsLockupViewModel')
            if renderer:
                endpoint = renderer.get('onTap', {}).get('innertubeCommand', {}).get('reelWatchEndpoint', {})
                video_id = endpoint.get('videoId')
                if video_id:
                    videos[video_id] = {'videoId': video_id, 'title': renderer.get('overlayMetadata', {}).get('primaryText', {}).get('content', ''), 'url': 'https://www.youtube.com/shorts/' + video_id}
        tokens = [x['continuationCommand']['token'] for x in walk(data) if 'continuationCommand' in x]
        if not args.all_pages or not tokens:
            break
        token = tokens[0]
        if token in seen_tokens:
            raise RuntimeError('Repeated channel continuation token')
        seen_tokens.add(token)
        context = json.loads(re.search(r'"INNERTUBE_CONTEXT":(\{.*?\}),"INNERTUBE_CONTEXT_CLIENT_NAME"', html).group(1))
        data = json.loads(fetch('https://www.youtube.com/youtubei/v1/browse', {'context': context, 'continuation': token}))
    save('chuchu-shorts-index.json', {'channelUrl': 'https://www.youtube.com/@chuchu_cook/shorts', 'completePublicTraversal': args.all_pages and not tokens, 'entries': list(videos.values())})
    print(json.dumps({'count': len(videos), 'first': list(videos.values())[:8]}, ensure_ascii=False))
    if args.fetch:
        prior_path = SOURCE / 'chuchu-source-review.json'
        prior = {e['videoId']: e for e in json.loads(prior_path.read_text(encoding='utf8'))['entries']} if prior_path.exists() else {}
        entries = list(ThreadPoolExecutor(max_workers=4).map(lambda e: prior.get(e['videoId']) if prior.get(e['videoId'], {}).get('checkedOn') else details(e), list(videos.values())[:args.limit]))
        save('chuchu-source-review.json', {'completePublicTraversal': args.all_pages and not tokens and len(entries) == len(videos), 'entries': entries})
        print(json.dumps(entries[:1], ensure_ascii=False))
