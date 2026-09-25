const http = require('http');

const code = `
import bpy

objs = []
for obj in bpy.context.scene.objects:
    pos = obj.location
    objs.append(f"{obj.name}: ({pos.x:.2f}, {pos.y:.2f}, {pos.z:.2f})")

__result__ = " | ".join(objs)
`;

const data = JSON.stringify({ code });

const options = {
  hostname: '127.0.0.1',
  port: 9876,
  path: '/',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('Response:', body));
});

req.on('error', error => console.error(error));
req.write(data);
req.end();
