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

async function testConnection(username) {
    return new Promise((resolve) => {
        const conn = new Client();
        console.log(`Trying SSH to 192.168.0.69 with user "${username}"...`);
        conn.on('ready', async () => {
            console.log(`SSH Connection SUCCESSFUL with user: ${username}!`);
            try {
                const info = await runCommand(conn, 'whoami && hostname');
                console.log('User/Host:', info.out.trim());
                
                // Check docker containers
                const docker = await runCommand(conn, 'docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"');
                console.log('\nDocker Containers:\n' + docker.out);
                
                // Check nginx files or docker compose files on C drive
                const dirCheck = await runCommand(conn, 'powershell -Command "Get-ChildItem -Path C:\\ -Depth 1 | Select-Object Name"');
                console.log('\nC Drive contents:\n' + dirCheck.out);
                
                resolve({ success: true, conn });
            } catch (e) {
                console.error('Error running commands:', e);
                resolve({ success: true, conn });
            }
        });
        conn.on('error', (err) => {
            console.log(`Failed with user "${username}":`, err.message);
            resolve({ success: false, err });
        });
        conn.connect({ ...config, username });
    });
}

async function main() {
    let res = await testConnection('pratham');
    if (!res.success) {
        res = await testConnection('Pratham');
    }
    if (res.conn) {
        res.conn.end();
    }
}

main().catch(console.error);
