"""Factory attendance API. Attendance events are append-only."""
import base64
import io
import time
import os
from datetime import datetime
from zoneinfo import ZoneInfo

import numpy as np
from deepface import DeepFace
from flask import Blueprint, current_app, jsonify, request
from flask_bcrypt import Bcrypt
from bson import ObjectId
from PIL import Image
from scipy.spatial.distance import cosine
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

factory_bp = Blueprint("factory", __name__, url_prefix="/api/factory")
IST = ZoneInfo("Asia/Kolkata")


def _db():
    return current_app.config["DB"]


def _owner_username():
    return os.getenv("FACTORY_OWNER_USERNAME", "yash").strip().lower()


def _actor():
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return ""
    serializer = URLSafeTimedSerializer(os.getenv("FACTORY_SESSION_SECRET", "local-dev-factory-secret-change-me"), salt="factory-session")
    try:
        claims = serializer.loads(header[7:], max_age=60 * 60 * 12)
        username = claims.get("username", "")
        if claims.get("role") == "owner" and username == _owner_username():
            return username
        manager = _db().factory_managers.find_one({"username": username, "active": True})
        return username if manager and claims.get("role") == "manager" else ""
    except (BadSignature, SignatureExpired):
        return ""


def _manager():
    actor = _actor()
    return _db().factory_managers.find_one({"username": actor, "active": True}) if actor else None


def _owner_required():
    return _actor() == _owner_username()


@factory_bp.post("/signin")
def signin():
    data = request.get_json(silent=True) or {}
    username, password = data.get("username", "").strip().lower(), data.get("password", "")
    serializer = URLSafeTimedSerializer(os.getenv("FACTORY_SESSION_SECRET", "local-dev-factory-secret-change-me"), salt="factory-session")
    owner_username = _owner_username()
    owner_password = os.getenv("FACTORY_OWNER_PASSWORD", "")
    if username == owner_username and owner_password and password == owner_password:
        user = {"username": owner_username, "role": "owner", "name": os.getenv("FACTORY_OWNER_NAME", "Yash")}
        return jsonify(success=True, user=user, token=serializer.dumps({"username": owner_username, "role": "owner"}))
    manager = _db().factory_managers.find_one({"username": username, "active": True})
    if manager and Bcrypt(current_app).check_password_hash(manager["password"], password):
        user = {"username": username, "role": "manager", "name": manager["name"]}
        return jsonify(success=True, user=user, token=serializer.dumps({"username": username, "role": "manager"}))
    return jsonify(success=False, error="Username or password is incorrect"), 401


@factory_bp.get("/overview")
def overview():
    actor = _actor()
    manager = _manager()
    is_owner = actor == _owner_username()
    if not is_owner and not manager:
        return jsonify(success=False, error="Sign in required"), 401
    db = _db()
    query = {} if is_owner else {"factory_id": {"$in": manager.get("factory_ids", [])}}
    factories = list(db.factories.find(query, {"name": 1, "location": 1}))
    factory_ids = [str(item["_id"]) for item in factories]
    workers = list(db.factory_workers.find({"factory_id": {"$in": factory_ids}, "active": True}, {"name": 1, "worker_id": 1, "factory_id": 1, "role": 1}))
    event_query = {"factory_id": {"$in": factory_ids}}
    events = list(db.factory_attendance.find(event_query).sort("timestamp", -1).limit(200))
    managers = list(db.factory_managers.find({}, {"name": 1, "username": 1, "factory_ids": 1, "active": 1})) if is_owner else []
    def clean(doc):
        doc["id"] = str(doc.pop("_id"))
        return doc
    return jsonify(success=True, factories=[clean(x) for x in factories], workers=[clean(x) for x in workers], managers=[clean(x) for x in managers], events=[clean(x) for x in events], role="owner" if is_owner else "manager")


@factory_bp.post("/factories")
def add_factory():
    if not _owner_required():
        return jsonify(success=False, error="Only the owner can add factories"), 403
    data = request.get_json(silent=True) or {}
    name = data.get("name", "").strip()
    if not name:
        return jsonify(success=False, error="Factory name is required"), 400
    result = _db().factories.insert_one({"name": name, "location": data.get("location", "").strip(), "created_at": time.time()})
    return jsonify(success=True, id=str(result.inserted_id)), 201


@factory_bp.post("/managers")
def add_manager():
    if not _owner_required():
        return jsonify(success=False, error="Only the owner can add managers"), 403
    data = request.get_json(silent=True) or {}
    name, username, password = (data.get(k, "").strip() for k in ("name", "username", "password"))
    factory_ids = data.get("factory_ids", [])
    if not name or not username or not password or not factory_ids:
        return jsonify(success=False, error="Name, username, password, and at least one factory are required"), 400
    if username.lower() == _owner_username() or _db().factory_managers.find_one({"username": username.lower()}):
        return jsonify(success=False, error="That username is unavailable"), 409
    bcrypt = Bcrypt(current_app)
    _db().factory_managers.insert_one({"name": name, "username": username.lower(), "password": bcrypt.generate_password_hash(password).decode(), "factory_ids": factory_ids, "active": True, "created_at": time.time()})
    return jsonify(success=True), 201


@factory_bp.post("/workers")
def add_worker():
    manager = _manager()
    actor = _actor()
    if actor != _owner_username() and not manager:
        return jsonify(success=False, error="Sign in required"), 401
    data = request.get_json(silent=True) or {}
    name, worker_id, factory_id = (data.get(k, "").strip() for k in ("name", "worker_id", "factory_id"))
    images = data.get("images")
    if not name or not worker_id or not factory_id or not isinstance(images, list) or len(images) != 5:
        return jsonify(success=False, error="Worker details and five enrollment photos are required"), 400
    if manager and factory_id not in manager.get("factory_ids", []):
        return jsonify(success=False, error="You do not manage this factory"), 403
    db = _db()
    try:
        factory_object_id = ObjectId(factory_id)
    except Exception:
        return jsonify(success=False, error="Factory not found"), 404
    if not db.factories.find_one({"_id": factory_object_id}):
        return jsonify(success=False, error="Factory not found"), 404
    if db.factory_workers.find_one({"worker_id": worker_id, "factory_id": factory_id}):
        return jsonify(success=False, error="Worker ID already exists in this factory"), 409
    detector = current_app.config.get("MTCNN_DETECTOR")
    if detector is None:
        return jsonify(success=False, error="Face recognition is unavailable because TensorFlow/model setup is incomplete. Restart the backend after installing its requirements."), 503
    embeddings = []
    for index, image in enumerate(images, start=1):
        try:
            if not isinstance(image, str) or not image:
                return jsonify(success=False, error=f"Enrollment photo {index} is missing or invalid"), 400
            raw = image.split(",", 1)[-1]
            rgb = np.asarray(Image.open(io.BytesIO(base64.b64decode(raw))).convert("RGB"))
            # Enrollment intentionally accepts moderate pose changes. Recognition
            # remains stricter and still refuses close/ambiguous matches.
            faces = [face for face in detector.detect_faces(rgb) if face["confidence"] >= .80 and face["box"][2] >= 40 and face["box"][3] >= 40]
            if len(faces) != 1:
                return jsonify(success=False, error=f"Enrollment photo {index}: show exactly one face, closer to the camera, with your face unobstructed"), 422
            x, y, w, h = faces[0]["box"]
            face = rgb[max(0, y):y+h, max(0, x):x+w]
            rep = DeepFace.represent(np.asarray(Image.fromarray(face).resize((160, 160))), model_name="Facenet512", detector_backend="skip", enforce_detection=False)
            embeddings.append(rep[0]["embedding"])
        except Exception as error:
            current_app.logger.exception("Worker enrollment image %s processing failed", index)
            return jsonify(success=False, error=f"Could not process enrollment photo {index}: {error}"), 422
    db.factory_workers.insert_one({"name": name, "worker_id": worker_id, "factory_id": factory_id, "embeddings": embeddings, "active": True, "created_at": time.time()})
    return jsonify(success=True), 201


@factory_bp.post("/recognize")
def recognize_worker():
    manager = _manager()
    actor = _actor()
    if actor != _owner_username() and not manager:
        return jsonify(success=False, error="Sign in required"), 401
    data = request.get_json(silent=True) or {}
    factory_id, image = data.get("factory_id"), data.get("image", "")
    action = data.get("action")
    if not factory_id or action not in ("check-in", "check-out") or not image:
        return jsonify(success=False, error="Factory, action, and camera image are required"), 400
    if manager and factory_id not in manager.get("factory_ids", []):
        return jsonify(success=False, error="You do not manage this factory"), 403
    db = _db()
    workers = list(db.factory_workers.find({"factory_id": factory_id, "active": True}))
    if not workers:
        return jsonify(success=False, error="No enrolled workers in this factory"), 404
    try:
        rgb = np.asarray(Image.open(io.BytesIO(base64.b64decode(image.split(",", 1)[-1]))).convert("RGB"))
        detector = current_app.config["MTCNN_DETECTOR"]
        faces = [face for face in detector.detect_faces(rgb) if face["confidence"] >= .9 and face["box"][2] >= 50 and face["box"][3] >= 50]
        if len(faces) != 1:
            if not faces:
                return jsonify(success=False, code="no_face", face_detected=False, error="No face in view"), 422
            return jsonify(success=False, code="multiple_faces", face_detected=True, error="One person at a time, please"), 422
        x, y, w, h = faces[0]["box"]
        rep = DeepFace.represent(np.asarray(Image.fromarray(rgb[max(0, y):y+h, max(0, x):x+w]).resize((160, 160))), model_name="Facenet512", detector_backend="skip", enforce_detection=False)
        probe = np.asarray(rep[0]["embedding"])
        ranked = sorted((float(cosine(probe, np.mean(worker["embeddings"], axis=0))), worker) for worker in workers)
    except Exception:
        return jsonify(success=False, error="Could not read the camera image"), 400
    if not ranked or ranked[0][0] >= .42 or (len(ranked) > 1 and ranked[1][0] - ranked[0][0] < .08):
        return jsonify(success=False, code="uncertain_match", face_detected=True, error="Face match is uncertain. Please try again in better light."), 422
    worker = ranked[0][1]
    now = datetime.now(IST)
    today = now.strftime("%Y-%m-%d")
    latest = db.factory_attendance.find_one({"worker_id": worker["worker_id"], "factory_id": factory_id, "date": today}, sort=[("timestamp", -1)])
    if (action == "check-in" and latest and latest["action"] == "check-in") or (action == "check-out" and (not latest or latest["action"] != "check-in")):
        return jsonify(success=False, code="attendance_state", face_detected=True, worker={"name": worker["name"], "worker_id": worker["worker_id"]}, error="This worker's attendance state does not allow that action"), 409
    event = {"worker_id": worker["worker_id"], "worker_name": worker["name"], "factory_id": factory_id, "action": action, "timestamp": now.isoformat(), "date": today, "time": now.strftime("%I:%M:%S %p"), "timezone": "IST", "recorded_by": actor}
    db.factory_attendance.insert_one(event)
    return jsonify(success=True, face_detected=True, worker={"name": worker["name"], "worker_id": worker["worker_id"]}, event={k: event[k] for k in ("action", "timestamp", "time", "date", "timezone")})
