const http = require('http');

const code = `
import bpy
removed=[]
for obj in list(bpy.context.scene.objects):
    if 'campfire' in obj.name.lower():
        removed.append(obj.name)
        bpy.data.objects.remove(obj, do_unlink=True)
__result__ = f'Removed {len(removed)} objects: {removed}'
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
