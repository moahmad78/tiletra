import subprocess
import sys

def main():
    force = "--force" in sys.argv or True
    include_all = "--all" in sys.argv or True
    
    remote_cmd = (
        f'cd /var/www/intrihub && '
        f'node -e "'
        f'const env = require(\'dotenv\').config(); '
        f'const secret = process.env.CRON_SECRET; '
        f'fetch(\'http://127.0.0.1:3000/api/cron/app-update-reminder?force={str(force).lower()}&all={str(include_all).lower()}\', {{ '
        f'  headers: {{ Authorization: \'Bearer \' + secret }} '
        f'}}).then(r => r.json()).then(data => console.log(\'Result:\', JSON.stringify(data, null, 2))).catch(e => console.error(e));'
        f'"'
    )
    
    print("Dispatching App Update Notification to everyone across production VPS...")
    res = subprocess.run(["ssh", "root@50.6.200.135", remote_cmd], capture_output=True, text=True)
    print("STDOUT:\n", res.stdout)
    if res.stderr:
        print("STDERR:\n", res.stderr)

if __name__ == "__main__":
    main()
