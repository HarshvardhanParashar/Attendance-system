# Factory Attendance

A factory attendance portal with owner and manager access, worker enrollment, a camera check-in/check-out station, and attendance logs recorded in India Standard Time (IST).

## Requirements

- Python 3.12
- Node.js 20 or newer and npm
- A MongoDB database. MongoDB Atlas works; create a database user and allow your development machine's public IP in **Network Access → IP Access List**.
- A webcam for worker enrollment and attendance recognition

## Installation

Clone the repository and enter its folder:

```powershell
git clone https://github.com/HarshvardhanParashar/Factory-Attendance.git
cd Factory-Attendance
```

### Configure the backend

Create a virtual environment and install the Python packages:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set your MongoDB Atlas URI, database name, and owner credentials. Use a URL-encoded password in the MongoDB URI if it contains reserved characters. Set a long random session secret and a strong owner password. Keep `.env` private; it is not meant to be committed.

Example settings (replace every placeholder):

```env
MONGODB_URI=mongodb+srv://<database-user>:<url-encoded-password>@<cluster-host>/factory_attendance?retryWrites=true&w=majority
DATABASE_NAME=facerecognition
FACTORY_SESSION_SECRET=<long-random-secret>
FACTORY_OWNER_USERNAME=yash
FACTORY_OWNER_PASSWORD=<your-owner-password>
FACTORY_OWNER_NAME=Yash
```

Start the backend from the `backend` folder:

```powershell
.\.venv\Scripts\python.exe -X utf8 app.py
```

The API runs at `http://127.0.0.1:5000`. Keep this terminal open.

### Configure and start the frontend

Open a second PowerShell window in the repository folder, then run:

```powershell
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000/factory](http://localhost:3000/factory) and sign in with the owner username and password from `backend/.env`.

## Using the app

- The owner can add factories, add managers, view worker and attendance records, and manage owner access.
- Managers can enroll workers for their assigned factories and open the attendance camera station.
- Choose check-in or check-out once on the camera station. The station then keeps recognizing workers and records the selected event.
- Give the browser camera permission. Worker enrollment requires capturing that worker's face.
- Attendance timestamps are stored and displayed in IST.

## Production build

From `frontend`, run:

```powershell
npm run build
npm start
```

The backend must also be running and configured with the same MongoDB database. For a public deployment, use HTTPS so browsers can grant camera access, and configure production secrets through the hosting provider's environment settings rather than committing them to Git.

## Troubleshooting

- **MongoDB connection errors:** confirm the Atlas username/password, cluster host, database URI, and IP access list.
- **Camera does not start:** allow camera access in the browser and use `localhost` or an HTTPS origin.
- **Login rejected:** verify `FACTORY_OWNER_USERNAME` and `FACTORY_OWNER_PASSWORD` in `backend/.env`, then restart the backend.
- **API unavailable:** check that the backend is still running at `http://127.0.0.1:5000`.
