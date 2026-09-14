import { Client } from 'ssh2';

const config = {
    host: '192.168.0.69',
    port: 22,
    username: 'pratham',
    password: 'Youtuberwolf1',
    readyTimeout: 15000
};

function runCommand(conn, cmd) {
    return new Promise((resolve, reject) => {
        conn.exec(cmd, (err, stream) => {
            if (err) return reject(err);
            let out = '', errOut = '';
            stream.on('close', (code) => {
                resolve({ code, out, errOut });
            });
            stream.on('data', (d) => { out += d.toString(); });
            stream.stderr.on('data', (d) => { errOut += d.toString(); });
        });
    });
}

async function main() {
    const conn = new Client();
    conn.on('ready', async () => {
        console.log('Connected to remote PC.');
        
        // 1. Docker ps
        console.log('--- Docker PS ---');
        const docker = await runCommand(conn, 'docker ps --format "table {{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Ports}}"');
        console.log(docker.out);
        
        // 2. Nginx directory
        console.log('--- C:\\nginx ---');
        const nginxDir = await runCommand(conn, 'powershell -Command "Get-ChildItem -Recurse -Depth 2 C:\\nginx | Select-Object FullName"');
        console.log(nginxDir.out);
        
        // 3. Adguard directory
        console.log('--- C:\\adguard ---');
        const adguardDir = await runCommand(conn, 'powershell -Command "Get-ChildItem -Path C:\\adguard | Select-Object Name"');
        console.log(adguardDir.out);
        
        conn.end();
    });
    conn.connect(config);
}

main().catch(console.error);
