# Second machine deployment

How to add a second machine (**node-2**) to the Tailscale pool that already
runs on the first machine (**node-1**, the CachyOS Linux machine). You can
follow it yourself, or ask Claude to do it with the help of the
[checklist for Claude](#asking-claude-to-do-it) at the end.

The background, and the reasons for each setting, are in
[`tailscale-deployment.md`](tailscale-deployment.md). This page is the
short, concrete version for this pool.

## Where things stand

| | node-1 (done) | node-2 (this guide) |
|---|---|---|
| Machine | CachyOS Linux, Docker Engine | Linux or Windows |
| Tailscale | Joined | Join the same tailnet |
| Node port | 8081 | 8082 |
| GUI | `http://127.0.0.1:8090` on node-1 | `http://127.0.0.1:8090` on node-2 |
| Peer list | `config/peers.tailnet.yaml` lists node-1 only | Gets the same file, with node-2 added |

node-1 has been tested alone: every run kind passes, and the sharing switch
works and survives a restart. Still untested, and checked at the end of this
guide:

- one machine reaching the other's node;
- a batch spread across both machines;
- the sharing switch's effect on the other machine.

> **Secrets.** `POOL_TOKEN` is shared by every machine; `NODE_ADMIN_TOKEN` is
> different on each. Both live only in each machine's `.env` (git-ignored).
> Copy them by hand or with Taildrop; don't paste them into chat, an issue
> or a commit.

## 1. Prepare node-2

### Linux

1. Install Docker Engine (with the Compose plugin), Tailscale and git. On
   Arch or CachyOS:
   ```sh
   sudo pacman -S docker docker-compose tailscale git
   sudo systemctl enable --now docker tailscaled
   sudo usermod -aG docker "$USER"   # then log out and back in
   ```
2. Join the tailnet with the same account as node-1: `sudo tailscale up`.
3. Optional, but recommended so the node comes back after a reboot: install
   the Docker wait-for-Tailscale drop-in from
   [`tailscale-deployment.md` §5](tailscale-deployment.md#5-start-everything).

### Windows

1. Install **Docker Desktop** (WSL 2 backend), **Tailscale** and **Git for
   Windows**.
2. In Docker Desktop's settings, turn on *Start Docker Desktop when you sign
   in*.
3. Sign in to Tailscale with the same account as node-1.

On Windows the deployment has one open question, which section 6 checks
first: can Docker Desktop publish a port on the Tailscale IP? If it can't,
use the fallback in section 6.

## 2. Get the code

Clone the repository and check out the same commit as node-1:

```sh
git clone <repository-url> p2p-sim
cd p2p-sim
git checkout <same commit as node-1>   # node-1: git rev-parse HEAD
```

Run all the images from the **same commit** on both machines.
Mixed versions, or mixed CPU types (x86 and ARM), make PDES and attack runs
fail their "identical to one node" check.

> The sharing switch is uncommitted on node-1 as of 2026-12-02. Commit and
> push it before cloning, or node-2 gets the code without it.

## 3. Check that the machines see each other

On each machine, `tailscale ip -4` prints its address. Then, from either
machine:

```sh
tailscale ping <other machine's name or IP>
```

`via 192.168.x.x:41641` (a direct connection) is what you want. `via DERP(...)`
works, but makes PDES and attack runs slow; see
[Tailscale's connection troubleshooting](https://tailscale.com/kb/1257/connection-types).

## 4. Configure node-2

In the repository on node-2:

```sh
cp .env.example .env
```

Edit `.env`:

```sh
COMPOSE_FILE=docker-compose.yml:docker-compose.tailnet.yml:docker-compose.web.yml
COMPOSE_PATH_SEPARATOR=:

NODE_BIND=<node-2's Tailscale IP>
GATEWAY_PEERS=peers.tailnet.yaml
GATEWAY_LOCAL_NODES=node-2

POOL_TOKEN=<copy from node-1's .env, exactly>
NODE_ADMIN_TOKEN=<a new value, generated on node-2>
```

To generate the admin token:

- Linux: `openssl rand -hex 32`
- Windows (PowerShell):
  `-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })`

**Windows:** keep `COMPOSE_PATH_SEPARATOR=:` as it is. Docker Compose splits
`COMPOSE_FILE` on `;` by default on Windows, and this line overrides that.

## 5. Update the peer list on both machines

On node-1, edit `config/peers.tailnet.yaml` and add node-2:

```yaml
peers:
  - id: node-1
    url: http://<node-1's Tailscale IP>:8081
  - id: node-2
    url: http://<node-2's Tailscale IP>:8082
```

Copy that file to `config/peers.tailnet.yaml` on node-2. Both machines must
have the same file. Use IP addresses, not MagicDNS names: containers can't
resolve MagicDNS names.

Nodes read the peer list only at startup, so on node-1 restart the node (the
gateway picks up the change by itself):

```sh
docker compose restart node-1
```

## 6. Start node-2

On node-2:

```sh
docker compose up -d --build node-2 gateway
docker compose ps
```

Both containers should be `Up (healthy)`. The first build takes a few
minutes.

**Linux with ufw:** this machine's GUI reaches its own node through the
Tailscale IP, from inside a container, and ufw blocks that by default:

```sh
sudo ufw allow in from 172.16.0.0/12 to <node-2's Tailscale IP> port 8082 proto tcp
```

**Windows: does the port bind?** If `up` fails with
`cannot assign requested address` or `ports are not available` while
Tailscale is connected, Docker Desktop can't publish on the Tailscale IP. The
fallback (untested so far):

1. In `.env`, set `NODE_BIND=0.0.0.0`.
2. The node is now published on every interface, so in an **admin**
   PowerShell, allow the port only from the tailnet:
   ```powershell
   New-NetFirewallRule -DisplayName "p2p-sim node-2 (tailnet only)" -Direction Inbound `
     -Protocol TCP -LocalPort 8082 -RemoteAddress 100.64.0.0/10 -Action Allow
   ```
   Then check that the node can't be reached from another LAN device on
   `http://<node-2's LAN IP>:8082/health`. If it can, Windows Firewall has
   another rule that allows it, and you need to remove or narrow that rule.
3. `docker compose up -d node-2 gateway` again.

The pool token still protects every call except `/health`.

## 7. Verify

Run these on the machine named in each step. Replace `$POOL_TOKEN` with the
value from `.env` (on Linux: `set -a; . ./.env; set +a` loads it into the
shell).

1. **node-1 → node-2, from the host:**
   ```sh
   curl http://<node-2-ip>:8082/health
   ```
   The answer includes `"node_id":"node-2"` and `"sharing":true`.
2. **node-1 → node-2, from inside the node container.** Batches use this
   path:
   ```sh
   docker exec node-1 python3 -c "import urllib.request as u; print(u.urlopen('http://<node-2-ip>:8082/health').read())"
   ```
   Then the reverse, on node-2:
   ```sh
   docker exec node-2 python3 -c "import urllib.request as u; print(u.urlopen('http://<node-1-ip>:8081/health').read())"
   ```
3. **The pool token is enforced:**
   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' http://<node-2-ip>:8082/status
   ```
   This returns `401`. The same call with
   `-H "Authorization: Bearer $POOL_TOKEN"` does not.
4. **Both GUIs see both nodes:**
   - On each machine, the **Nodes** page shows two healthy nodes.
   - Its own node is marked *This machine*.
   - The "Who sees whom" matrix is all green.
5. **A batch uses both machines:** from node-1's GUI, run an M/M/1 batch of
   about 100 replications. The report's tasks per node lists both node-1
   and node-2.
6. **PDES across machines:** from the **Network** page, choose *Split one
   copy* with 2 regions and keep *Also run it on one node* ticked. The
   result must say *Identical to one node*. Then do the same with an attack
   campaign: *Split across nodes*, 2 parts.
7. **Sharing switch:**
   - On node-2's GUI, turn sharing **off**. node-1's Nodes page shows node-2
     as *Not sharing*.
   - Start a batch from node-1. Its report lists no tasks on node-2.
   - Start a batch from node-2's own GUI. It still uses node-1, and node-2
     works on it too.
   - Turn sharing back on.
8. **The admin token stays local.** From node-1, this must return `403`:
   ```sh
   curl -X PUT -H "Authorization: Bearer $POOL_TOKEN" -H 'Content-Type: application/json' \
     -d '{"sharing":false}' http://<node-2-ip>:8082/sharing
   ```

## Troubleshooting

| Symptom | Fix |
|---|---|
| GUI shows its own node down, but `curl` to it works from the host | Linux with ufw: add the ufw rule in section 6 |
| `node returned 401` on the Nodes page | `POOL_TOKEN` differs between the machines; copy it again |
| node-2 missing from node-1's Nodes page | node-1's `peers.tailnet.yaml` doesn't list it yet; the gateway rereads the file within a few seconds |
| node-1's batches never use node-2, but both GUIs show it healthy | node-1's node still has the old peer list: `docker compose restart node-1` |
| Container → other machine times out, host → other machine works | A peer URL uses a name instead of an IP, or a tailnet policy blocks the port |
| The sharing switch is greyed out | `NODE_ADMIN_TOKEN` is empty in that machine's `.env` |
| PDES says results differ from one node | Different commits or CPU types on the two machines |

More cases are in [`tailscale-deployment.md`](tailscale-deployment.md#troubleshooting).

## Asking Claude to do it

Claude can set node-2 up from a session opened **on node-2**, in this
repository. Claude can't type `sudo` passwords, sign in to Tailscale, or
install Docker Desktop. Do sections 1 to 3 yourself, then say something
like:

> Set up this machine as node-2 following docs/second-machine-deployment.md.
> node-1's Tailscale IP is `<ip>`. I've put POOL_TOKEN in `.env` myself.

Claude will then:

1. Check that Docker and Tailscale are running, and read this machine's
   Tailscale IP.
2. Fill in `.env`: generate `NODE_ADMIN_TOKEN` and keep your `POOL_TOKEN`.
   Claude never prints either token.
3. Write `config/peers.tailnet.yaml`. You copy it to node-1 and restart
   node-1's node (section 5).
4. Build and start `node-2` and the gateway, and give you any `sudo`,
   firewall or ufw command to run yourself.
5. Run the checks in section 7 that it can run from node-2, then tell you
   which to run on node-1. A Claude session on node-1 can run those too.
