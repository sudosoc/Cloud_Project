# Stage 1: Virtual machine (VMware Workstation)

The portal runs inside an Ubuntu Server VM, as three Docker containers behind Nginx.

## 1. Create the VM

In VMware Workstation: *Create a New Virtual Machine* (Typical).

| Setting | Value |
|---|---|
| Installer | `ubuntu-26.04.1-live-server-amd64.iso` |
| Name | `Quiz-VM` |
| Processors | 2 |
| Memory | 4 GB |
| Disk | 30 GB |
| Network adapter | Bridged (NAT also works) |

If VMware offers *Easy Install*, choosing "I will install the operating system later" and then
attaching the ISO gives the normal Ubuntu installer.

## 2. Install Ubuntu Server

Keep the defaults. Set your own user name and password, and tick **Install OpenSSH server**.
Do not select any extra snaps. Reboot when asked.

## 3. Install the portal

Find the address of the VM:

```bash
ip -br a
```

From Windows PowerShell you can then work over SSH, which allows copy and paste:

```powershell
ssh <user>@<vm-address>
```

In the VM:

```bash
git clone https://github.com/sudosoc/Cloud_Project.git
cd Cloud_Project
sudo bash scripts/setup_vm.sh
```

The script installs Docker, opens only SSH and HTTP in the firewall, creates random passwords
in `.env` and starts the containers.

## 4. Open it from the host

Browse to `http://<vm-address>/`. Show the sign-in accounts and their passwords:

```bash
sudo bash scripts/show_accounts.sh
```

Sign in as `admin` to create doctors, students and courses.

## 5. Checks and evidence

```bash
sudo bash scripts/smoke_test.sh
sudo docker compose ps
sudo docker network ls
sudo docker volume ls
sudo bash scripts/measure.sh
sudo bash scripts/backup_db.sh
```

Data survives a restart:

```bash
sudo docker compose down
sudo docker compose up -d --wait
```

Do not add `-v` to `down`: it deletes the data volume.

Screenshots for the report:

- [ ] The portal open in the host browser, with the VM address visible
- [ ] `docker compose ps` showing three healthy containers
- [ ] The smoke test output
- [ ] A submitted result before and after the restart
- [ ] The measurement output

## Running four copies

```bash
sudo docker compose up -d --scale backend=4
sudo docker compose ps
```

The administrator's overview shows which container answered; refresh it a few times.
Return to one copy with `--scale backend=1`.

## Optional desktop

Take the measurements first, because a desktop raises memory and disk use.

```bash
sudo apt update
sudo apt install -y ubuntu-desktop-minimal open-vm-tools-desktop
sudo reboot
```

## Backups

The setup script schedules a daily backup at 02:00 into `backups/` and keeps seven copies.

## One password for the demonstration

This asks for a password and gives it to the built-in accounts and the Docker manager. It is
stored only on the VM.

```bash
sudo bash scripts/set_password.sh
```

## Updating to a newer version

```bash
git pull
sudo bash scripts/setup_vm.sh
```

Accounts, quizzes and results are kept.

## Troubleshooting

If the containers are healthy but the page does not open from the host, rebuild Docker's network
rules:

```bash
sudo systemctl restart docker
sudo docker compose up -d --wait
```

```bash
sudo docker compose logs --tail 50 backend
```

## Be ready to answer

**What does the hypervisor do?** VMware shares the laptop's processor, memory, disk and network
with the guest, which runs its own operating system.

**What is the difference between an image and a container?** The image is the read-only package;
a container is a running copy of it.

**Why three containers?** Each has one job and can be rebuilt or scaled alone.

**Where is the data?** In the `db_data` volume, which outlives the database container.
