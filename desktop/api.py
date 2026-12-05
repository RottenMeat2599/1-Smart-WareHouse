"""Асинхронный транспорт общего API склада. Все callbacks выполняются в потоке Qt."""
import json
from urllib.parse import urlsplit

from PySide6.QtCore import QByteArray, QObject, QUrl
from PySide6.QtNetwork import QNetworkAccessManager, QNetworkRequest


def server_url(value):
    value = value.strip().rstrip("/")
    if "://" not in value:
        value = "http://" + value
    try:
        url = urlsplit(value)
        if (url.scheme not in ("http", "https") or not url.hostname or url.username
                or url.password or url.port == 0 or url.query or url.fragment
                or url.path not in ("", "/api/v1") or any(c.isspace() for c in value)):
            raise ValueError
    except ValueError:
        raise ValueError("Введите адрес сервера, например http://192.168.1.42:8080") from None
    return f"{url.scheme}://{url.netloc}"


class Api(QObject):
    def __init__(self, base, parent):
        super().__init__(parent)
        self.base = base
        self.manager = QNetworkAccessManager(self)

    def request(self, route, callback, body=None):
        request = QNetworkRequest(QUrl(self.base + "/api/v1/" + route))
        request.setTransferTimeout(5500)
        request.setRawHeader(b"Accept", b"application/json")
        # A task POST must never be replayed automatically on a redirected URL.
        request.setAttribute(QNetworkRequest.Attribute.RedirectPolicyAttribute,
                             QNetworkRequest.RedirectPolicy.ManualRedirectPolicy)
        if body is None:
            reply = self.manager.get(request)
        else:
            request.setHeader(QNetworkRequest.KnownHeaders.ContentTypeHeader, "application/json")
            reply = self.manager.post(request, QByteArray(json.dumps(body).encode("utf-8")))

        def finish():
            status = reply.attribute(QNetworkRequest.Attribute.HttpStatusCodeAttribute) or 0
            raw = bytes(reply.readAll())
            reply.deleteLater()
            try:
                data = json.loads(raw)
            except (ValueError, UnicodeError):
                data = None
            if not status:
                callback(None, "Сервер недоступен. Проверьте адрес и соединение.", status)
            elif not 200 <= status < 300:
                error = data.get("error") if isinstance(data, dict) else None
                message = error.get("message") if isinstance(error, dict) else None
                callback(None, message or f"Сервер вернул ошибку HTTP {status}.", status)
            elif not isinstance(data, dict):
                callback(None, "Сервер вернул нечитаемый ответ.", status)
            else:
                callback(data, "", status)

        reply.finished.connect(finish)
