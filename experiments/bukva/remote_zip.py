"""Чтение ZIP-архива по сети частями (HTTP Range), без скачивания целиком.

Только стандартная библиотека:
- оглавление архива читает zipfile через файловый объект поверх HTTP Range;
- каждый нужный файл скачивается одним запросом точного диапазона байтов
  и проверяется по CRC32 из оглавления.
"""

import io
import struct
import urllib.request
import zipfile
import zlib


class HttpRangeFile(io.RawIOBase):
    """Файл «только для чтения» поверх HTTP с поддержкой Range."""

    def __init__(self, url, timeout=60):
        self.url = url
        self.timeout = timeout
        self.pos = 0
        req = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.headers.get("Accept-Ranges") != "bytes":
                raise RuntimeError("Сервер не поддерживает загрузку частями (Accept-Ranges)")
            self.size = int(resp.headers["Content-Length"])
        self.requests = 0
        self.bytes_read = 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=io.SEEK_SET):
        if whence == io.SEEK_SET:
            self.pos = offset
        elif whence == io.SEEK_CUR:
            self.pos += offset
        elif whence == io.SEEK_END:
            self.pos = self.size + offset
        return self.pos

    def readinto(self, buffer):
        if self.pos >= self.size:
            return 0
        data = fetch_range(self.url, self.pos, min(self.pos + len(buffer), self.size) - 1, self.timeout)
        n = len(data)
        buffer[:n] = data
        self.pos += n
        self.requests += 1
        self.bytes_read += n
        return n


def fetch_range(url, start, end, timeout=60):
    """Байты [start, end] включительно."""
    req = urllib.request.Request(url, headers={"Range": f"bytes={start}-{end}"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if resp.status != 206:
            raise RuntimeError(f"Ожидался ответ 206, получен {resp.status}")
        return resp.read()


def open_remote_zip(url, buffer_size=1 << 16):
    """ZipFile поверх HTTP — для чтения оглавления и небольших файлов."""
    raw = HttpRangeFile(url)
    return zipfile.ZipFile(io.BufferedReader(raw, buffer_size=buffer_size)), raw


# Локальный заголовок файла в ZIP: 30 байт + имя + дополнительное поле.
_LOCAL_HEADER = struct.Struct("<4s5H3L2H")
_MAX_EXTRA = 1024  # с запасом на длину имени и дополнительного поля


def download_member(url, info, timeout=120):
    """Скачать один файл архива одним запросом. Возвращает его байты."""
    if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
        raise RuntimeError(f"{info.filename}: неподдерживаемое сжатие {info.compress_type}")
    start = info.header_offset
    end = start + _LOCAL_HEADER.size + _MAX_EXTRA + info.compress_size - 1
    blob = fetch_range(url, start, end, timeout)

    fields = _LOCAL_HEADER.unpack_from(blob)
    if fields[0] != b"PK\x03\x04":
        raise RuntimeError(f"{info.filename}: неверная сигнатура локального заголовка")
    name_len, extra_len = fields[9], fields[10]
    data_start = _LOCAL_HEADER.size + name_len + extra_len
    payload = blob[data_start : data_start + info.compress_size]
    if len(payload) != info.compress_size:
        raise RuntimeError(f"{info.filename}: получено меньше данных, чем ожидалось")

    data = payload if info.compress_type == zipfile.ZIP_STORED else zlib.decompress(payload, -15)
    if zlib.crc32(data) & 0xFFFFFFFF != info.CRC:
        raise RuntimeError(f"{info.filename}: не совпала контрольная сумма CRC32")
    return data
