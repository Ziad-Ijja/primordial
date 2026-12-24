"""Read single members out of a remote zip using HTTP range requests."""
import io
import re
import urllib.request
import zipfile


class HttpFile(io.RawIOBase):
    def __init__(self, url: str, block: int = 1 << 20):
        self.url, self.block, self.pos, self.cache = url, block, 0, {}
        with self._open("bytes=0-0") as r:
            self.size = int(r.headers["Content-Range"].split("/")[1])

    def _open(self, rng: str):
        req = urllib.request.Request(self.url, headers={"Range": rng, "User-Agent": "python-urllib"})
        r = urllib.request.urlopen(req, timeout=90)
        if r.status != 206:
            raise OSError("server does not support range requests")
        return r

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = off + (0, self.pos, self.size)[whence]
        return self.pos

    def readinto(self, buf):
        n = min(len(buf), self.size - self.pos)
        if n <= 0:
            return 0
        i = self.pos // self.block
        if i not in self.cache:
            lo = i * self.block
            with self._open(f"bytes={lo}-{min(lo + self.block, self.size) - 1}") as r:
                self.cache[i] = r.read()
        off = self.pos - i * self.block
        chunk = self.cache[i][off : off + n]
        buf[: len(chunk)] = chunk
        self.pos += len(chunk)
        return len(chunk)


def extract(url: str, pattern: str, out_dir):
    """Extract members whose name matches `pattern`; zipfile checks each CRC."""
    names = []
    with zipfile.ZipFile(io.BufferedReader(HttpFile(url), 1 << 16)) as z:
        for n in z.namelist():
            if re.search(pattern, n) and "__MACOSX" not in n:
                name = n.rsplit("/", 1)[-1]
                (out_dir / name).write_bytes(z.read(n))
                names.append(name)
    return names
