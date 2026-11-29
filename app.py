
from flask import Flask, request, jsonify
from flask_cors import CORS
import librosa
import numpy as np
import joblib
import os
import tempfile
import subprocess
import imageio_ffmpeg

# -----------------------------------
# 1. Initialize Flask application
# -----------------------------------



BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(
    __name__,
    static_folder=os.path.join(BASE_DIR, "frontend"),
    static_url_path="/static"
)

CORS(app)

# -----------------------------------
# 2. Load trained SVM model and labels
# -----------------------------------

model_path = os.path.join(BASE_DIR, "ser_svm_model.pkl")
labels_path = os.path.join(BASE_DIR, "ser_labels.pkl")

model = joblib.load(model_path)
labels = joblib.load(labels_path)

print("Emotia AI model loaded successfully!")

# FFmpeg executable
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Silence threshold
SILENCE_THRESHOLD = 0.003


# -----------------------------------
# 3. Homepage route
# -----------------------------------

@app.route("/", methods=["GET"])
def home():
    return app.send_static_file("index.html")


# -----------------------------------
# 4. Convert uploaded audio to WAV
# -----------------------------------

def convert_to_wav(input_path, output_path):

    command = [
        FFMPEG,
        "-y",
        "-i", input_path,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        output_path
    ]

    result = subprocess.run(
        command,
        capture_output=True,
        text=True,
        timeout=60
    )

    if result.returncode != 0:
        raise ValueError(
            "Audio conversion failed. Please upload a valid audio file."
        )


# -----------------------------------
# 5. Extract audio features
# -----------------------------------

def extract_features(audio_path):

    audio, sr = librosa.load(
        audio_path,
        sr=16000,
        duration=4
    )

    if len(audio) == 0:
        raise ValueError(
            "No speech detected. Please record or upload audio containing your voice."
        )

    # Check audio energy
    audio_energy = float(np.sqrt(np.mean(audio ** 2)))

    print("DEBUG - Audio RMS:", audio_energy)
    print("DEBUG - Maximum amplitude:", float(np.max(np.abs(audio))))
    print("DEBUG - Minimum amplitude:", float(np.min(np.abs(audio))))

    if audio_energy < SILENCE_THRESHOLD:
        raise ValueError(
            "No speech detected. Please record or upload audio containing your voice."
        )

    # Pad or trim audio to 4 seconds
    target_length = 64000

    if len(audio) < target_length:
        audio = np.pad(
            audio,
            (0, target_length - len(audio))
        )
    else:
        audio = audio[:target_length]

    # Extract 40 MFCC features
    mfcc = librosa.feature.mfcc(
        y=audio,
        sr=sr,
        n_mfcc=40
    )

    # Additional audio features
    zcr = librosa.feature.zero_crossing_rate(y=audio)
    rms = librosa.feature.rms(y=audio)

    spectral_centroid = librosa.feature.spectral_centroid(
        y=audio,
        sr=sr
    )

    spectral_bandwidth = librosa.feature.spectral_bandwidth(
        y=audio,
        sr=sr
    )

    # Combine all 84 features
    features = np.concatenate([
        np.mean(mfcc, axis=1),
        np.std(mfcc, axis=1),
        [np.mean(zcr)],
        [np.mean(rms)],
        [np.mean(spectral_centroid)],
        [np.mean(spectral_bandwidth)]
    ])

    return features.reshape(1, -1)


# -----------------------------------
# 6. Emotion prediction route
# -----------------------------------

@app.route("/predict", methods=["POST"])
def predict():

    if "audio" not in request.files:
        return jsonify({
            "error": "No audio file received."
        }), 400

    audio_file = request.files["audio"]

    if audio_file.filename == "":
        return jsonify({
            "error": "Please select an audio file."
        }), 400

    input_path = None
    wav_path = None

    try:

        # Save uploaded audio temporarily
        suffix = os.path.splitext(audio_file.filename)[1].lower()

        if not suffix:
            suffix = ".webm"

        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=suffix
        ) as temp_file:

            input_path = temp_file.name
            audio_file.save(input_path)

        # Convert audio to WAV
        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".wav"
        ) as wav_file:

            wav_path = wav_file.name

        convert_to_wav(input_path, wav_path)

        # Extract features and check silence
        features = extract_features(wav_path)

        # Predict emotion
        prediction = model.predict(features)[0]

        if isinstance(labels, dict):
            emotion = labels[prediction]
        else:
            emotion = labels[int(prediction)]

        # Calculate relative SVM score
        scores = np.asarray(
            model.decision_function(features)[0],
            dtype=float
        )

        exp_scores = np.exp(
            scores - np.max(scores)
        )

        percentages = (
            exp_scores / np.sum(exp_scores)
        ) * 100

        confidence = round(
            float(np.max(percentages)),
            2
        )

        return jsonify({
            "emotion": str(emotion),
            "confidence": confidence,
            "confidence_type": "relative SVM score, not calibrated probability"
        })

    except ValueError as error:

        return jsonify({
            "error": str(error)
        }), 400

    except subprocess.TimeoutExpired:

        return jsonify({
            "error": "Audio conversion timed out. Please try a shorter recording."
        }), 500

    except Exception as error:

        print("Prediction error:", error)

        return jsonify({
            "error": "Unable to process this audio. Please try another recording."
        }), 500

    finally:

        # Delete temporary audio files
        for path in [input_path, wav_path]:

            if path and os.path.exists(path):
                os.remove(path)


# -----------------------------------
# 7. Run application
# -----------------------------------

if __name__ == "__main__":

    port = int(os.environ.get("PORT", 5000))

    app.run(
        host="0.0.0.0",
        port=port,
        debug=False
    )
