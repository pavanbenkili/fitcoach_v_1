# Deploy FitCoach on AWS EC2

One small server runs everything: nginx (port 80) -> website (Next.js) and API (NestJS, at `/api`).
The database is a SQLite file on the server disk, so run **one** instance (no auto scaling).

## 1. Create the server (AWS console)
1. EC2 -> Launch instance. Name `fitcoach`, image **Ubuntu 24.04**, type **t3.small** (t3.micro also works with the swap the script adds).
2. Key pair: create one and download the `.pem` file.
3. Network: allow **SSH (22) from My IP**, **HTTP (80)** and **HTTPS (443)** from anywhere. Do NOT open 3000 or 4000.
4. Storage 20 GB. Launch.
5. (Recommended) Elastic IP -> allocate and associate it, so the address survives a stop/start.

## 2. Install
Connect (EC2 console -> Connect -> EC2 Instance Connect, or `ssh -i key.pem ubuntu@<ip>`), then:

    curl -fsSL https://raw.githubusercontent.com/pavanbenkili/fitcoach_v_1/main/deploy/ec2-setup.sh -o ec2-setup.sh
    sudo bash ec2-setup.sh

Takes about 5-10 minutes. Open `http://<your-ip>` when it finishes.
Use `BRANCH=<name>` in front of `sudo bash` to deploy another branch.

## 3. First login
Register your own account right away: the **first account becomes the admin**.
Do not use the default `admin@fitcoach.local` / `Admin@12345` from the README on a public server.

## 4. Optional
- AI coach: `sudo nano /opt/fitcoach/backend/.env`, set `ANTHROPIC_API_KEY=...`, then `sudo systemctl restart fitcoach-backend`.
- Domain + HTTPS: point an A record to the Elastic IP, then
  `sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d your.domain`,
  then set `FRONTEND_URL=https://your.domain` in the `.env` and restart the backend.

## Update after you push changes
    sudo bash /opt/fitcoach/deploy/update.sh

## Handy commands
    sudo systemctl status fitcoach-backend fitcoach-frontend
    sudo journalctl -u fitcoach-backend -f
    cp /var/lib/fitcoach/fitcoach.db ~/fitcoach-backup.db     # backup (also snapshot the EBS volume)
