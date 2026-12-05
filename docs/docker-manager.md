# Docker manager

A web interface for the portal's containers, built for this project. It runs as its own
Compose project (`exam-manager`) on port 9000.

```bash
sudo bash scripts/manager.sh
```

Open `http://<vm-address>:9000/`. The password is shown by `sudo bash scripts/show_accounts.sh`.

| Page | Shows |
|---|---|
| Overview | Portal containers with health, CPU and memory, backend scaling, disk use |
| Containers | Every container on the machine |
| Logs | Live logs with a filter |
| Images | Local images and sizes |
| Volumes & networks | Which containers share which network |
| Events | Starts, stops and health changes of the last hour |

Controls (start, stop, restart, pause, crash test) work only on the exam portal's containers.
**Crash test** ends a container's main process, and the restart policy brings it back.

## Security

The manager mounts the Docker socket, which equals root access to the machine. It therefore
asks for a password, hides secret environment values, and should only run on a private network
such as the VMware NAT network. The connection is plain HTTP. Stop it when not needed:

```bash
sudo docker compose --env-file .env -f manager/compose.yaml down
```
