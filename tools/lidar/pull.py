#!/usr/bin/env python3
"""A big file fetched in pieces, eight at a time: the National Map sends about 0.1 MB a second to each request, and a scan's tile
is 300 MB. What has come is kept beside the file, so one cut off goes on where it was.

  python3 tools/lidar/pull.py FOLDER URL [URL ...]
"""
import os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

PIECE = 1 << 21


def ask(url, more, n=8):
    for i in range(n):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'course-tool/1.0', **more}), timeout=60) as h: return h.status, h.headers, h.read()
        except Exception:
            if i == n - 1: raise
            time.sleep(2 * i + 2)


def pull(url, folder, at_once=8):
    """the file's path, once all of it is there"""
    f = os.path.join(folder, os.path.basename(url)); part, done = f + '.part', f + '.done'
    if os.path.exists(f): return f
    st, hd, _ = ask(url, {'Range': 'bytes=0-0'})
    if st != 206: raise RuntimeError(f'{url} is not sent in pieces')
    size = int(hd['Content-Range'].split('/')[1]); have = set(map(int, open(done).read().split())) if os.path.exists(part) and os.path.exists(done) else set()
    if not have:
        with open(part, 'wb') as o: o.truncate(size)
        open(done, 'w').close()
    def one(k):
        a, b = k * PIECE, min(size, (k + 1) * PIECE); st, _, d = ask(url, {'Range': f'bytes={a}-{b - 1}'})
        if st != 206 or len(d) != b - a: raise RuntimeError(f'{url}: piece {k} came short')
        with open(part, 'r+b') as o: o.seek(a); o.write(d)
        with open(done, 'a') as o: o.write(f'{k}\n')
    with ThreadPoolExecutor(at_once) as ex: list(ex.map(one, [k for k in range(-(-size // PIECE)) if k not in have]))
    os.rename(part, f); os.remove(done); return f


if __name__ == '__main__':
    for u in sys.argv[2:]: t = time.time(); print(pull(u, sys.argv[1]), f'{time.time() - t:.0f} s', flush=True)
