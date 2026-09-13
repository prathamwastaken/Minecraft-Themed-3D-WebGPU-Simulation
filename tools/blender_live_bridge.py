import bpy
import json
import queue
import threading
import traceback
from http.server import HTTPServer, BaseHTTPRequestHandler
import socketserver

DEFAULT_PORT = 9876
task_queue = queue.Queue()

class ReusableHTTPServer(HTTPServer):
    allow_reuse_address = True

class BlenderBridgeHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length).decode('utf-8')
        
        try:
            data = json.loads(post_data)
            code = data.get('code', '')
            
            completion_event = threading.Event()
            result_container = {'success': False, 'output': None, 'error': None}
            
            task_queue.put((code, completion_event, result_container))
            completion_event.wait(timeout=120.0)
            
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(result_container).encode('utf-8'))
        except Exception as e:
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({'success': False, 'error': str(e), 'trace': traceback.format_exc()}).encode('utf-8'))

    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(json.dumps({'status': 'online', 'blender_version': bpy.app.version_string}).encode('utf-8'))

    def log_message(self, format, *args):
        pass

def timer_callback():
    while not task_queue.empty():
        try:
            code, event, result = task_queue.get_nowait()
            try:
                local_scope = {'bpy': bpy}
                exec(code, local_scope)
                result['success'] = True
                result['output'] = local_scope.get('__result__', 'Executed successfully')
            except Exception as e:
                result['success'] = False
                result['error'] = str(e)
                result['trace'] = traceback.format_exc()
            finally:
                event.set()
        except queue.Empty:
            break
    return 0.05

def start_server():
    # Clean up existing server if running
    old_server = bpy.app.driver_namespace.get('blender_bridge_server')
    if old_server:
        try:
            old_server.shutdown()
            old_server.server_close()
        except Exception:
            pass

    server = None
    active_port = DEFAULT_PORT
    
    # Try default port, or find next available port
    for port in range(DEFAULT_PORT, DEFAULT_PORT + 10):
        try:
            server = ReusableHTTPServer(('0.0.0.0', port), BlenderBridgeHandler)
            active_port = port
            break
        except OSError:
            continue

    if not server:
        print("[Live Blender Bridge] Error: Could not bind to any port in range 9876-9885.")
        return

    bpy.app.driver_namespace['blender_bridge_server'] = server
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()
    
    if not bpy.app.timers.is_registered(timer_callback):
        bpy.app.timers.register(timer_callback, persistent=True)
    
    print(f"\n==================================================")
    print(f" [Live Blender Bridge] Active on port {active_port}")
    print(f" Connected to Blender {bpy.app.version_string}")
    print(f"==================================================\n")

start_server()
