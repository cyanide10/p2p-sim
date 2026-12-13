# Deploying across real machines with Tailscale

This guide runs **the whole project on every machine**: each machine has its
own node and its own GUI (the gateway), and all machines join one Tailscale
network (a "tailnet"). Tailscale gives the pool:

- WireGuard encryption between machines;
- reachability across NAT and different networks, with no port forwarding;
- access rules that decide which devices may talk to the nodes.

Each machine's GUI has a **sharing switch** (Nodes page → *This machine*):

- **Sharing on** (the default): other machines can send work to this one.
- **Sharing off**: other machines can't send it new work, but runs you start
  from this machine's GUI still spread over every machine that is sharing.
  Work already running when you switch it off finishes.

The node runs in the background whether or not the GUI is open, so a machine
whose GUI is closed keeps serving the pool. The setting is saved on the node
and survives restarts.

Nodes find each other through `peers.yaml`, so only addresses and a few
settings differ from the single-host Docker setup.

> **Scope.** Tailscale controls *who can reach* the pool. It does not fix the
> browser-side issues in [`security-audit.md`](security-audit.md) (M-1
> cross-site requests, M-2 DNS rebinding): a malicious site open in a browser
> on a pool machine can still start runs. Every node trusts every other
> node's results, so only add machines you control.

## 1. Plan the layout

Example used below: three machines, one node each, a GUI on each.

| Machine (tailnet name) | Tailscale IP | Runs | Node port | GUI |
|---|---|---|---|---|
| `lab-pc-1` | `100.64.0.1` | `node-1`, gateway | 8081 | `http://127.0.0.1:8090` |
| `lab-pc-2` | `100.64.0.2` | `node-2`, gateway | 8082 | `http://127.0.0.1:8090` |
| `laptop`   | `100.64.0.3` | `node-3`, gateway | 8083 | `http://127.0.0.1:8090` |

Use your own names and IPs (`tailscale ip -4` on each machine).

**Same CPU type everywhere.** If you mix x86 and ARM machines, the maths
library can round results differently. PDES and attack runs would then fail
their "identical to a single-process run" check, even though nothing is
broken.

## 2. Join the machines

On every machine:

1. Install Tailscale and Docker (Linux: Docker Engine with the Compose
   plugin; Windows or macOS: Docker Desktop), and clone this repository at
   the same commit.
2. Log in to the same tailnet: `sudo tailscale up` on Linux, or the
   Tailscale app on Windows and macOS. For a machine without a screen, use a
   tagged auth key (section 7): `sudo tailscale up --auth-key=<key>`.
3. Note the machine's address: `tailscale ip -4`.

Check that the machines reach each other **directly**:

```sh
tailscale ping lab-pc-2
# good:  pong from lab-pc-2 (100.64.0.2) via 192.168.1.20:41641 in 1ms
# bad:   pong from lab-pc-2 (100.64.0.2) via DERP(fra) in 38ms
```

"via DERP" means traffic goes through a Tailscale relay server. That works,
but it adds tens of milliseconds to every request.

- **M/M/1 and network batches:** these barely notice.
- **PDES and attack runs:** these wait for a round trip every lock-step
  round, so the speedup can disappear. Attack runs and quiet stretches of a
  network run skip ahead many windows per round, and the planner picks a cut
  that suits the measured round trip, but a busy network still needs about
  one round trip per window. For network runs, use no more parts than the
  network has sites joined by slow links. See
  [split runs across networks](2026-12-06-split-runs-across-networks.md).

Machines on the same LAN almost always connect directly. If yours do not,
see [Tailscale's connection troubleshooting](https://tailscale.com/kb/1257/connection-types).

**Windows with Docker Desktop: check this first.** The steps below publish
node ports on the Tailscale IP and let containers reach other machines'
Tailscale IPs. Both work on Linux. On Docker Desktop, test them on the first
two machines (section 8, checks 1 and 2) before setting up the rest.

## 3. Shared peer list

All machines must use the same peer list. Copy the example and fill in the
Tailscale IPs:

```sh
cp config/peers.tailnet.example.yaml config/peers.tailnet.yaml
```

```yaml
peers:
  - id: node-1
    url: http://100.64.0.1:8081
  - id: node-2
    url: http://100.64.0.2:8082
  - id: node-3
    url: http://100.64.0.3:8083
```

Copy the finished file to every machine. It is git-ignored, so your
addresses stay out of the repository.

**Use IPs, not MagicDNS names.** The nodes run inside containers, and
Docker's internal DNS usually does not forward to Tailscale's resolver.
`http://lab-pc-2:8082` may resolve on the host but fail inside a node.

## 4. Per-machine settings

Each machine gets its own `.env` in the repository root. Compose reads it
automatically, and it is git-ignored.

```sh
cp .env.example .env
```

Example for `lab-pc-2`:

```sh
# Which Compose files to use, so plain `docker compose ...` picks the tailnet setup.
COMPOSE_FILE=docker-compose.yml:docker-compose.tailnet.yml:docker-compose.web.yml
COMPOSE_PATH_SEPARATOR=:

# Publish the node port on this machine's Tailscale IP only.
NODE_BIND=100.64.0.2

# The same on every machine.
POOL_TOKEN=<shared pool secret>

# Different on every machine: only this machine's node and GUI know it.
NODE_ADMIN_TOKEN=<this machine's own secret>

# The GUI on this machine reads the tailnet peer list and controls node-2.
GATEWAY_PEERS=peers.tailnet.yaml
GATEWAY_LOCAL_NODES=node-2
```

- **`NODE_BIND`** publishes the node port only on the Tailscale interface,
  never on the LAN or the internet. This matters because Docker-published
  ports bypass host firewalls such as ufw.
- **`POOL_TOKEN`** must be the same everywhere (generate it once with
  `openssl rand -hex 32`). Nodes then refuse every call except `GET /health`
  without it.
- **`NODE_ADMIN_TOKEN`** is what lets the GUI switch sharing on or off. Make
  a new one per machine (`openssl rand -hex 32` again), and never reuse the
  pool token: every machine knows that one. Leave it empty and the node
  always shares and the switch is greyed out.
- **`GATEWAY_LOCAL_NODES`** names this machine's node. Only that node gets
  the admin token, and the GUI preselects it as the coordinator.
- **`GUI_BIND`** stays at its default, `127.0.0.1`. Every machine has its
  own GUI, so nobody needs to open another machine's.

## 5. Start everything

On each machine, start **its own node and the gateway**:

```sh
# lab-pc-1
docker compose up -d --build node-1 gateway
# lab-pc-2
docker compose up -d --build node-2 gateway
# laptop
docker compose up -d --build node-3 gateway
```

Then open `http://127.0.0.1:8090` on that machine.

If `up` fails with `cannot assign requested address`, Tailscale was not
connected when Docker tried to publish the port. Connect Tailscale, then
start the node again.

**After a reboot.** Both containers restart by themselves
(`restart: unless-stopped`), but only once Docker is running and Tailscale
is connected:

- **Linux:** enable both services: `sudo systemctl enable --now docker tailscaled`.
  Docker can start before Tailscale has its address. The node then fails
  with `cannot assign requested address`, and Docker does not retry it. Make
  Docker wait for the address (up to 60 s) with a drop-in:

  ```sh
  sudo mkdir -p /etc/systemd/system/docker.service.d
  sudo tee /etc/systemd/system/docker.service.d/wait-tailscale.conf >/dev/null <<'EOF'
  [Unit]
  After=tailscaled.service
  Wants=tailscaled.service

  [Service]
  ExecStartPre=/bin/sh -c 'for i in $(seq 60); do ip -4 addr show dev tailscale0 2>/dev/null | grep -q "inet 100\." && exit 0; sleep 1; done; exit 0'
  EOF
  sudo systemctl daemon-reload
  ```

  Without it, run `docker compose up -d node-N` again after a reboot.
- **Linux with ufw:** the GUI reaches this machine's node through its
  Tailscale IP from inside a container, which ufw blocks by default. Allow it
  once: `sudo ufw allow in from 172.16.0.0/12 to <tailscale-ip> port <node-port> proto tcp`.
- **Windows and macOS:** in Docker Desktop, turn on *Start Docker Desktop
  when you sign in*. Tailscale starts at sign-in by default. Docker Desktop
  only starts once someone signs in, so a Windows machine that should serve
  the pool must sign in after a reboot.

## 6. Switch sharing

On a machine's GUI, open **Nodes**. The *This machine* box has the switch:

- Turn it **off** while you need the machine for yourself. Other machines'
  runs stop sending it work; anything already running here finishes.
- Turn it back **on** to give its compute to the pool again.

Other machines show it as **Not sharing** on their Nodes page, and their node
pickers skip it. The setting is kept when the GUI is closed and after a
restart.

To check it from a shell (token set):

```sh
curl -H "Authorization: Bearer $POOL_TOKEN" http://100.64.0.2:8082/sharing
# {"sharing":false,"controllable":true,"changed_at":"..."}
```

## 7. Restrict access with a tailnet policy

By default every device on a tailnet can reach every other. Tag the pool
machines and let only them reach the node ports. Each machine's GUI is on
loopback, so it needs no rule.

To tag a machine, use the admin console (Machines → ⋯ → Edit ACL tags) or
run `sudo tailscale up --advertise-tags=tag:p2p-node` (repeat any flags you
used with `up` before). Tagged machines don't have key expiry, so they stay
on the tailnet. For machines without a screen, create an auth key with the
tag in the admin console (Settings → Keys).

Policy additions (merge these into your existing policy file):

```jsonc
{
  "tagOwners": {
    "tag:p2p-node": ["autogroup:admin"]
  },
  "acls": [
    // Nodes call each other (tasks, PDES steps, health), and each machine's
    // gateway calls every node.
    { "action": "accept", "src": ["tag:p2p-node"], "dst": ["tag:p2p-node:8081-8084"] }
  ]
}
```

A policy with an `acls` section denies everything it does not allow. If your
tailnet still uses the default allow-all rule, keep the rules you rely on
(SSH, file sharing) alongside these.

**Optional: open one machine's GUI from elsewhere.** If you want to view a
machine's GUI from your phone or another laptop, turn on **MagicDNS** and
**HTTPS certificates** (admin console → DNS), tag that machine
`tag:p2p-gateway` too, allow it with
`{ "action": "accept", "src": ["autogroup:member"], "dst": ["tag:p2p-gateway:443"] }`,
and run `tailscale serve --bg 8090` on it. Anyone allowed can then switch
that machine's sharing, so keep this to machines whose owners agree.

## 8. Verify

1. **Host to host:** from any machine, `curl http://100.64.0.2:8082/health`
   returns `{"status":"ok","node_id":"node-2",...,"sharing":true}`. With a
   pool token set, `curl http://100.64.0.2:8082/status` returns `401`, and
   `curl -H "Authorization: Bearer $POOL_TOKEN" ...` does not.
2. **Container to remote node.** This is the path batches actually use:
   ```sh
   docker exec node-1 python3 -c "import urllib.request as u; print(u.urlopen('http://100.64.0.2:8082/health').read())"
   ```
3. **Pool view:** each machine's Nodes page shows every node healthy, its own
   node marked *This machine*, and the "Who sees whom" matrix fully green.
4. **A real run:** launch a small M/M/1 batch. The report should list tasks
   on every node.
5. **Sharing:** switch one machine's sharing off, then start a batch from
   another machine. The report lists no tasks on the machine that is not
   sharing. Start a batch from that machine itself: it still uses the others.
6. **Policy check:** from a machine *without* the tag, `curl` to a node port
   should time out.

## 9. Adding or removing a machine

Membership is static. For a step-by-step walkthrough of adding node-2 to a
running node-1, see [`second-machine-deployment.md`](second-machine-deployment.md).

1. Add the new node to `peers.tailnet.yaml` on **every** machine, then
   restart all nodes and gateways.
2. For a fourth node, also add a `node-4` entry to `docker-compose.tailnet.yml`
   and add `docker-compose.node4.yml` to that machine's `COMPOSE_FILE`.

Nodes do not reload the peer list while running. To keep a machine in the
list but out of the pool for a while, switch its sharing off instead.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Linux with ufw: `curl` to the node works from the host, but the GUI shows this machine's own node down (`context deadline exceeded`) | ufw drops traffic from containers to the host's own Tailscale IP. Allow it: `sudo ufw allow in from 172.16.0.0/12 to <tailscale-ip> port <node-port> proto tcp` |
| Node healthy from the host, unreachable from other nodes | Peer URL uses a MagicDNS name (use the IP), or a policy rule is missing |
| `cannot assign requested address` on `up` | Tailscale not connected yet, or `NODE_BIND` is not this machine's Tailscale IP |
| PDES slower than one node | Relayed (DERP) connection; check `tailscale ping` |
| PDES or attack run fails its identical-result check | Machines with different CPU types or images; use the same image everywhere |
| Gateway shows a node as down after its laptop slept | Expected; the node's batches re-dispatch elsewhere, and it rejoins when awake |
| Cluster page says `node returned 401: missing or invalid pool token` | `POOL_TOKEN` differs between the gateway and that node, or is missing on one of them |
| A node or the GUI answers `421 unknown host` | You used a DNS name that is not a Tailscale (`*.ts.net`) name, IP or peer-list host; add it to `NODE_ALLOWED_HOSTS` / `GATEWAY_ALLOWED_HOSTS` |
| The sharing switch is greyed out | `NODE_ADMIN_TOKEN` is empty, or differs between this machine's node and gateway |
| A run fails with `423 ... not sharing` | You picked another machine's node, and its owner switched sharing off; pick this machine's node |
| Node exits with `NODE_ADMIN_TOKEN must differ from POOL_TOKEN` | Give the admin token its own value |
