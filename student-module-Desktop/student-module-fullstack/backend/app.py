from flask import Flask, jsonify
from flask_cors import CORS
from models import init_db
from routes.auth import auth_bp
from routes.student import student_bp
from routes.admin import admin_bp


def create_app():
    app = Flask(__name__)
    CORS(app)
    init_db()

    app.register_blueprint(auth_bp)
    app.register_blueprint(student_bp)
    app.register_blueprint(admin_bp)

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({"status": "ok", "service": "CampusHire Student Module API"})

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
