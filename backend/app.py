# app.py - OPTIMIZED VERSION
import os
import time
import logging
import threading
from flask import Flask
from flask_cors import CORS
from pymongo import MongoClient
from pymongo.errors import PyMongoError, ServerSelectionTimeoutError
from dotenv import load_dotenv
from flask_bcrypt import Bcrypt
import numpy as np

from factory.routes import factory_bp

# Logging setup
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

load_dotenv()

# MongoDB setup
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017/")
DB_NAME = os.getenv("DATABASE_NAME", "facerecognition")

client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=int(os.getenv("MONGO_SERVER_SELECTION_TIMEOUT_MS", "5000")),
    connectTimeoutMS=int(os.getenv("MONGO_CONNECT_TIMEOUT_MS", "5000")),
)
db = client[DB_NAME]

# OPTIMIZED MODEL MANAGER CLASS
class ModelManager:
    """
    Singleton class to manage face recognition models
    Ensures models are loaded only once and shared across all requests
    """
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialize_models()
        return cls._instance

    def _initialize_models(self):
        """Initialize all face recognition models with proper error handling"""
        logger.info("🤖 Starting model initialization...")
        start_time = time.time()

        self.models_ready = False
        self.detector = None
        self.deepface_ready = False

        try:
            # 1. Initialize MTCNN detector with optimized parameters
            from mtcnn import MTCNN
            logger.info("Loading MTCNN detector...")
            self.detector = MTCNN()
            logger.info("✅ MTCNN detector loaded successfully")

            # 2. Preload DeepFace model properly
            from deepface import DeepFace
            logger.info("Warming up DeepFace Facenet512 model...")

            # Force model download and initialization with dummy prediction
            dummy_img = np.zeros((160, 160, 3), dtype=np.uint8)

            # This forces the model to be downloaded and cached
            _ = DeepFace.represent(
                dummy_img, 
                model_name='Facenet512', 
                detector_backend='skip',
                enforce_detection=False
            )

            # Additional warm-up with different image size
            dummy_img_2 = np.ones((224, 224, 3), dtype=np.uint8) * 128
            _ = DeepFace.represent(
                dummy_img_2, 
                model_name='Facenet512', 
                detector_backend='skip',
                enforce_detection=False
            )

            self.deepface_ready = True
            logger.info("✅ DeepFace Facenet512 model warmed up successfully")

            self.models_ready = True

            initialization_time = time.time() - start_time
            logger.info(f"🎉 All models initialized successfully in {initialization_time:.2f} seconds")

        except Exception as e:
            logger.error(f"❌ Model initialization failed: {e}")
            self.models_ready = False
            raise e

    def get_detector(self):
        """Get the MTCNN detector instance"""
        if not self.models_ready:
            raise RuntimeError("Models not properly initialized")
        return self.detector

    def is_ready(self):
        """Check if all models are ready"""
        return self.models_ready and self.deepface_ready

    def health_check(self):
        """Perform model health check"""
        try:
            if not self.models_ready:
                return False

            # Test MTCNN
            test_img = np.random.randint(0, 255, (100, 100, 3), dtype=np.uint8)
            _ = self.detector.detect_faces(test_img)

            # Test DeepFace
            from deepface import DeepFace
            test_face = np.random.randint(0, 255, (160, 160, 3), dtype=np.uint8)
            _ = DeepFace.represent(
                test_face, 
                model_name='Facenet512', 
                detector_backend='skip',
                enforce_detection=False
            )

            return True

        except Exception as e:
            logger.error(f"Model health check failed: {e}")
            return False

# Initialize the model manager (singleton)
logger.info("Initializing Model Manager...")
try:
    model_manager = ModelManager()
except Exception as model_error:
    logger.exception("Face models unavailable; starting management API without camera recognition: %s", model_error)
    model_manager = None

# Flask app
app = Flask(__name__)
CORS(app)

# Configure Flask app with factory database and face detector.
app.config["DB"] = db
app.config["MTCNN_DETECTOR"] = model_manager.get_detector() if model_manager else None

bcrypt = Bcrypt(app)

# Health check endpoint
@app.route('/health', methods=['GET'])
def health_check():
    """Check model and database health without hanging on an unavailable Atlas cluster."""
    model_status = bool(model_manager and model_manager.is_ready())
    model_health = bool(model_manager and model_manager.health_check())
    try:
        client.admin.command("ping")
        database_status = "connected"
    except PyMongoError:
        database_status = "unavailable"

    healthy = model_status and model_health and database_status == "connected"
    return {
        "status": "healthy" if healthy else "unhealthy",
        "models_ready": model_status,
        "models_healthy": model_health,
        "database": database_status,
        "error": None if database_status == "connected" else "Cannot reach MongoDB. Check the Atlas IP Access List and connection string.",
        "timestamp": time.time()
    }, 200 if healthy else 503


@app.errorhandler(ServerSelectionTimeoutError)
def database_unavailable(_error):
    """Return an actionable response when MongoDB cannot be reached."""
    logger.exception("MongoDB server selection failed")
    return {
        "success": False,
        "error": "MongoDB is unreachable. Check that this computer's public IP is in the Atlas IP Access List and that the cluster is active.",
    }, 503

# Register the factory API only.
app.register_blueprint(factory_bp)
logger.info("Factory attendance blueprint registered")

# List all registered routes
logger.info("\nRegistered Flask Routes:")
for rule in app.url_map.iter_rules():
    logger.info(f"  {rule}")

if __name__ == "__main__":
    logger.info("🚀 Starting Flask server...")
    logger.info("Starting on http://127.0.0.1:5000; camera recognition ready=%s", bool(model_manager and model_manager.is_ready()))
    app.run(host="127.0.0.1", port=5000, debug=False)
