# Factory Attendance

A face-based factory attendance portal with owner and manager access, worker enrollment, check-in/check-out stations, and attendance logs in India Standard Time.

## Free public demo

The face-recognition backend runs locally because it loads TensorFlow and DeepFace models. Cloudflare Quick Tunnel can give the local Next.js app a temporary public HTTPS URL at no charge. Your computer must stay on, online, and running the app and tunnel. The URL changes each time the tunnel is restarted; this is a demo/share link, not always-on hosting.

Before sharing the URL, set a strong owner password and session secret in `backend/.env`:

```env
FACTORY_OWNER_USERNAME=yash
FACTORY_OWNER_PASSWORD=replace-this-with-a-strong-password
FACTORY_SESSION_SECRET=replace-this-with-a-long-random-secret
```

Also set `MONGODB_URI` to your Atlas connection string and add the public IP of this computer to the Atlas project's **Network Access → IP Access List**.

### Start the backend

From the `backend` folder:

```powershell
.\.venv\Scripts\python.exe -X utf8 app.py
```

### Start the frontend

From the `frontend` folder, use the production server for the public demo:

```powershell
npm run build
npm start
```

### Open a free HTTPS tunnel

Install `cloudflared`, then in a third terminal run:

```powershell
cloudflared tunnel --url http://localhost:3000
```

Open the `https://…trycloudflare.com` address printed in that terminal. Keep all three terminals running. Stop the tunnel with Ctrl+C when you want to close the public link.

Quick Tunnel URLs are temporary, have no uptime guarantee, and can be opened by anyone who gets the URL. The app still requires an owner or manager login.

## Local-only run

If the backend virtual environment does not exist yet, create it and install dependencies from `backend`:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Then run the backend command above and use `npm ci` followed by `npm run dev` from `frontend`. Open [http://localhost:3000/factory](http://localhost:3000/factory). The root URL redirects to the factory portal. The health endpoint is [http://127.0.0.1:5000/health](http://127.0.0.1:5000/health).

The owner can add factories and managers. Managers can enroll workers and run the attendance camera for assigned factories. The camera needs browser permission; the deployed HTTPS tunnel provides a secure browser context.
