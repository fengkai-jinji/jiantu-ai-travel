"""Local Amap adapter. Keys stay on the server; request bodies are not logged."""
import json
import math
import os
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit, parse_qsl
from urllib.error import HTTPError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]


def settings():
    values = {}
    path = ROOT / '.env'
    if path.exists():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                key, value = line.split('=', 1)
                values[key.strip()] = value.strip().strip('\"').strip("'")
    for name in ['AMAP_MAPS_API_KEY', 'AMAP_JS_API_KEY', 'AMAP_JS_SECURITY_CODE', 'LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL']:
        if os.environ.get(name):
            values[name] = os.environ[name]
    return values


def api_key():
    key = settings().get('AMAP_MAPS_API_KEY')
    if not key:
        raise ValueError('请在本地 .env 中配置 AMAP_MAPS_API_KEY。')
    return key


def amap(path, params, timeout=20):
    url = 'https://restapi.amap.com/v3/' + path + '?' + urlencode({**params, 'key': api_key()})
    try:
        with urlopen(url, timeout=timeout) as response:
            data = json.load(response)
    except Exception:
        raise ValueError('高德服务连接失败，请检查网络后重试。') from None
    if data.get('status') != '1':
        code = str(data.get('infocode', 'UNKNOWN'))
        raise ValueError('高德查询失败，错误码：' + code[:20] + '。请检查 Key 权限及配额。')
    return data


def text(value, label, maximum=80):
    if not isinstance(value, str) or not value.strip() or len(value) > maximum:
        raise ValueError('请填写有效的' + label + '。')
    return value.strip()


def coordinate(value):
    try:
        parts = value.split(',')
        if len(parts) != 2:
            raise ValueError()
        x, y = map(float, parts)
        if not (math.isfinite(x) and math.isfinite(y) and -180 <= x <= 180 and -90 <= y <= 90):
            raise ValueError()
        return f'{x},{y}'
    except (AttributeError, TypeError, ValueError):
        raise ValueError('地点坐标无效，请重新搜索并选择地点。') from None


def places(body, timeout=20):
    data = amap('place/text', {'keywords': text(body.get('keywords'), '地点'),
                'city': text(body.get('city'), '城市', 40), 'citylimit': 'true', 'offset': 8, 'extensions': 'base'}, timeout=timeout)
    return {'places': [{'id': p['id'], 'name': p['name'],
                       'address': p.get('address') if isinstance(p.get('address'), str) else '',
                       'location': p['location']} for p in data.get('pois', []) if p.get('location')]}


def nearby(body, timeout=12):
    location = coordinate(body.get('location'))
    keywords = body.get('keywords', '')
    if not isinstance(keywords, str) or len(keywords) > 40:
        raise ValueError('周边搜索关键词无效。')
    data = amap('place/around', {'location': location, 'keywords': keywords.strip(), 'types': '050000',
                'radius': 2000, 'sortrule': 'distance', 'offset': 5, 'page': 1, 'extensions': 'base'}, timeout=timeout)
    found = []
    for poi in (data.get('pois') or [])[:5]:
        if not isinstance(poi, dict) or not isinstance(poi.get('name'), str) or not poi['name'].strip():
            continue
        try:
            position = coordinate(poi.get('location'))
        except ValueError:
            continue
        try:
            distance = float(poi.get('distance'))
            distance = int(distance) if math.isfinite(distance) and 0 <= distance <= 50000 else None
        except (TypeError, ValueError):
            distance = None
        found.append({'id': str(poi.get('id') or position), 'name': poi['name'], 'location': position,
                      'address': poi.get('address') if isinstance(poi.get('address'), str) else '',
                      'distance': distance, 'type': poi.get('type') if isinstance(poi.get('type'), str) else ''})
    return {'places': found, 'radius': 2000, 'source': '高德地图 Web 服务 · 周边搜索',
            'queriedAt': datetime.now(timezone.utc).isoformat()}


def points(polyline):
    """Keep only bounded GCJ-02 coordinates returned by Amap."""
    if not isinstance(polyline, str) or len(polyline) > 120000:
        return []
    result = []
    try:
        for point in polyline.split(';'):
            lng, lat = (float(value) for value in point.split(','))
            if not (math.isfinite(lng) and math.isfinite(lat) and abs(lng) <= 180 and abs(lat) <= 90):
                return []
            result.append([lng, lat])
            if len(result) > 6000:
                return []
    except (ValueError, TypeError):
        return []
    return result


def walking(body):
    origin, destination = coordinate(body.get('origin')), coordinate(body.get('destination'))
    if origin == destination:
        raise ValueError('起点和终点相同，请重新选择。')
    data = amap('direction/walking', {'origin': origin, 'destination': destination})
    paths = data.get('route', {}).get('paths') or []
    if not paths:
        raise ValueError('高德未返回步行路线，请调整地点或在高德地图确认。')
    routes = []
    for path in paths[:3]:
        route = {'distance': int(path.get('distance') or 0), 'duration': int(path.get('duration') or 0),
                 'steps': [s.get('instruction', '') for s in path.get('steps', []) if s.get('instruction')]}
        geometry = [{'kind': '步行', 'path': points(s.get('polyline'))} for s in path.get('steps', [])]
        geometry = [segment for segment in geometry if len(segment['path']) >= 2]
        if geometry:
            route['geometry'] = geometry
        routes.append(route)
    return {'routes': routes,
            'source': '高德地图 Web 服务 · 步行路径规划',
            'queriedAt': datetime.now(timezone.utc).isoformat(),
            'notice': '普通步行路线，未核实台阶、电梯、盲道或临时障碍；耗时为估算，不是所选出发时刻的预测。'}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, payload):
        raw = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        if self.path == '/trip-api/map-config':
            config = settings()
            self.reply(200, {'key': config.get('AMAP_JS_API_KEY', '') if config.get('AMAP_JS_SECURITY_CODE') else '',
                             'serviceHost': '/trip-api/_AMapService'})
        elif self.path.startswith('/trip-api/_AMapService/'):
            config = settings()
            code = config.get('AMAP_JS_SECURITY_CODE')
            path = urlsplit(self.path)
            upstream_path = path.path.removeprefix('/trip-api/_AMapService/')
            if not code or not upstream_path.startswith(('v3/', 'v4/', 'v5/')) or '..' in upstream_path:
                self.reply(404, {'error': '地图服务不可用。'})
                return
            query = urlencode([*parse_qsl(path.query, keep_blank_values=True), ('jscode', code)])
            host = 'https://webapi.amap.com/' if upstream_path.startswith('v4/map/styles') else 'https://restapi.amap.com/'
            try:
                with urlopen(host + upstream_path + '?' + query, timeout=15) as response:
                    raw, content_type, status = response.read(5_000_001), response.headers.get('Content-Type', 'application/json'), response.status
            except HTTPError as error:
                raw, content_type, status = error.read(5_000_001), error.headers.get('Content-Type', 'application/json'), error.code
            except Exception:
                self.reply(502, {'error': '高德地图服务连接失败。'})
                return
            if len(raw) > 5_000_000:
                self.reply(502, {'error': '地图服务响应过大。'})
                return
            self.send_response(status)
            self.send_header('Content-Type', content_type)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            try:
                self.wfile.write(raw)
            except (BrokenPipeError, ConnectionResetError):
                pass
        elif self.path == '/trip-api/status':
            from agent import llm_ready
            from kb import load_kb
            try:
                api_key()
                configured = {'configured': True, 'agentConfigured': llm_ready(), 'agentStreaming': True}
            except ValueError:
                configured = {'configured': False, 'agentConfigured': llm_ready(), 'agentStreaming': True}
            try:
                topics, entries = load_kb()
                configured.update({'kbConfigured': True, 'kbTopics': topics, 'kbCount': len(entries)})
            except Exception:
                configured.update({'kbConfigured': False, 'kbTopics': [], 'kbCount': 0})
            self.reply(200, configured)
        else:
            self.reply(404, {'error': '接口不存在。'})

    def chat_stream(self, body):
        from uuid import uuid4
        from agent import chat
        request_id, sequence = uuid4().hex, 0
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'close')
        self.send_header('X-Accel-Buffering', 'no')
        self.end_headers()
        self.close_connection = True

        def emit(kind, payload):
            nonlocal sequence
            sequence += 1
            event = {'requestId': request_id, 'seq': sequence, 'type': kind, 'payload': payload}
            self.wfile.write(('event: ' + kind + '\ndata: ' + json.dumps(event, ensure_ascii=False) + '\n\n').encode('utf-8'))
            self.wfile.flush()
        try:
            emit('accepted', {})
            reply = chat(body, emit=emit)
            emit('result', {'reply': reply})
            emit('done', {})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except ValueError as error:
            try:
                emit('error', {'message': str(error)})
            except (BrokenPipeError, ConnectionResetError):
                pass
        except Exception:
            try:
                emit('error', {'message': '出行助手处理失败，请稍后重试。'})
            except (BrokenPipeError, ConnectionResetError):
                pass

    def do_POST(self):
        local_host = '127.0.0.1:' + str(self.server.server_port)
        if self.headers.get('Host') != local_host or self.headers.get('Origin') not in (None, 'http://' + local_host):
            self.reply(403, {'error': '请求来源无效。'})
            return
        from routes import compare
        from agent import chat
        from kb import ask as kb_ask
        limit = 32000 if self.path in ('/trip-api/chat', '/trip-api/chat-stream', '/trip-api/kb') else 4096
        handler = {'/trip-api/places': places, '/trip-api/walking': walking,
                   '/trip-api/compare': compare, '/trip-api/chat': chat, '/trip-api/chat-stream': chat,
                   '/trip-api/kb': kb_ask}.get(self.path)
        if not handler:
            self.reply(404, {'error': '接口不存在。'})
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= limit:
                raise ValueError('请求内容过长或为空。')
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError('请求格式无效。')
            if self.path == '/trip-api/chat-stream':
                self.chat_stream(body)
            else:
                self.reply(200, handler(body))
        except (ValueError, UnicodeDecodeError) as error:
            self.reply(400, {'error': str(error) if not isinstance(error, json.JSONDecodeError) else '请求格式无效。'})
        except Exception:
            self.reply(502, {'error': '地图服务暂时不可用，请稍后重试。'})


if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1', 8766), Handler)
    print('Jiantu maps ready: http://127.0.0.1:8766', flush=True)
    server.serve_forever()
