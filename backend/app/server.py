#!/usr/bin/env python3
"""
Simple Flask backend for face detection demo.

Endpoints:
 - GET /stats -> returns in-memory demo stats
 - POST /analyze -> accepts multipart/form-data field 'image' (file) OR JSON { image: <base64> }

If OpenCV (`cv2`) and Caffe models are available under `backend-py/models/`, the server
will attempt to run DNN detection (res10_300x300_ssd). Otherwise it returns a simulated result.
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import base64
import io
import os
import random
import time

try:
    import cv2
    import numpy as np
    HAS_CV = True
except Exception:
    HAS_CV = False

try:
    import face_recognition as fr
    HAS_FR = True
except Exception:
    HAS_FR = False

APP_DIR = os.path.dirname(__file__)
MODELS_DIR = os.path.join(APP_DIR, 'models')

app = Flask(__name__)
CORS(app)

# simple in-memory stats for demo
stats = {
    'focusPercentage': 62,
    'totalFacesDetected': 14,
}

# face DB: stores dict label -> [encodings]
FACE_DB_PATH = os.path.join(APP_DIR, 'face_db.pkl')
def load_face_db():
    if os.path.exists(FACE_DB_PATH):
        try:
            import pickle
            with open(FACE_DB_PATH, 'rb') as f:
                return pickle.load(f)
        except Exception:
            return {}
    return {}

def save_face_db(db):
    try:
        import pickle
        with open(FACE_DB_PATH, 'wb') as f:
            pickle.dump(db, f)
    except Exception as e:
        print('Failed to save face db:', e)

face_db = load_face_db()

# optionally load DNN
_dnn_net = None
_dnn_loaded = False

def try_load_dnn():
    global _dnn_net, _dnn_loaded
    if _dnn_loaded:
        return _dnn_net is not None
    _dnn_loaded = True
    if not HAS_CV:
        return False
    proto = os.path.join(MODELS_DIR, 'deploy.prototxt')
    model = os.path.join(MODELS_DIR, 'res10_300x300_ssd_iter_140000.caffemodel')
    if os.path.exists(proto) and os.path.exists(model):
        try:
            net = cv2.dnn.readNetFromCaffe(proto, model)
            _dnn_net = net
            return True
        except Exception as e:
            print('Failed to load DNN model:', e)
            _dnn_net = None
            return False
    return False

@app.route('/stats', methods=['GET'])
def get_stats():
    return jsonify(stats)

def _decode_image_from_request(req):
    # Try multipart file field 'image'
    if 'image' in req.files:
        file = req.files['image']
        data = file.read()
        return data
    # Try JSON base64
    if req.is_json:
        j = req.get_json()
        if j and 'image' in j:
            b64 = j['image']
            try:
                return base64.b64decode(b64)
            except Exception:
                return None
    return None

@app.route('/analyze', methods=['POST'])
def analyze():
    img_bytes = _decode_image_from_request(request)
    if not img_bytes:
        return jsonify({'error': 'No image provided'}), 400

    # Attempt DNN if available
    detections_list = []
    used_dnn = False
    if try_load_dnn() and _dnn_net is not None:
        try:
            arr = np.frombuffer(img_bytes, dtype=np.uint8)
            img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            (h, w) = img.shape[:2]
            blob = cv2.dnn.blobFromImage(cv2.resize(img, (300, 300)), 1.0,
                                         (300, 300), (104.0, 177.0, 123.0))
            _dnn_net.setInput(blob)
            detections = _dnn_net.forward()
            for i in range(0, detections.shape[2]):
                confidence = float(detections[0, 0, i, 2])
                if confidence > 0.5:
                    box = detections[0, 0, i, 3:7] * np.array([w, h, w, h])
                    (x1, y1, x2, y2) = box.astype('int')
                    detections_list.append({
                        'score': confidence,
                        'box': {'x': int(x1), 'y': int(y1), 'width': int(x2 - x1), 'height': int(y2 - y1)}
                    })
            used_dnn = True
        except Exception as e:
            print('DNN analyze error:', e)

    # fallback: simulated detection if no real detections
    if not detections_list:
        detected = 1 if random.random() > 0.45 else 0
        if detected:
            detections_list.append({'score': 0.9, 'box': {'x': 10, 'y': 10, 'width': 100, 'height': 100}})

    # Simple centroid-based tracker: assign temporary IDs
    # Keep trackers in-memory across requests
    if 'trackers' not in globals():
        globals()['trackers'] = {}
        globals()['next_tracker_id'] = 1

    trackers = globals()['trackers']
    next_id = globals()['next_tracker_id']

    # compute centroids for detections
    det_centroids = []
    for d in detections_list:
        b = d['box']
        cx = b['x'] + b['width'] // 2
        cy = b['y'] + b['height'] // 2
        det_centroids.append((cx, cy))

    assigned_ids = []
    # naive matching: for each detection find nearest tracker within threshold
    used_tracker_ids = set()
    for idx, (d, c) in enumerate(zip(detections_list, det_centroids)):
        best_id = None
        best_dist = None
        for tid, t in trackers.items():
            tx, ty = t['centroid']
            dist = (tx - c[0])**2 + (ty - c[1])**2
            if best_dist is None or dist < best_dist:
                best_dist = dist
                best_id = tid
        # threshold (squared) e.g., 10000 ~ 100px
        if best_id is not None and best_dist is not None and best_dist < 10000 and best_id not in used_tracker_ids:
            # assign
            d['id'] = best_id
            trackers[best_id]['centroid'] = c
            trackers[best_id]['last_seen'] = time.time()
            used_tracker_ids.add(best_id)
            assigned_ids.append(best_id)
        else:
            # new tracker
            tid = next_id
            next_id += 1
            d['id'] = tid
            trackers[tid] = {'centroid': c, 'last_seen': time.time()}
            used_tracker_ids.add(tid)
            assigned_ids.append(tid)

    # garbage collect old trackers (not seen for 10s)
    nowt = time.time()
    remove = [tid for tid, t in trackers.items() if nowt - t['last_seen'] > 10]
    for tid in remove:
        del trackers[tid]

    globals()['next_tracker_id'] = next_id

    stats['totalFacesDetected'] += len(detections_list)
    stats['focusPercentage'] = max(0, min(100, stats['focusPercentage'] + (len(detections_list) if len(detections_list) else -1)))

    return jsonify({'faces': detections_list, 'usedDnn': used_dnn})


@app.route('/enroll', methods=['POST'])
def enroll():
    """Enroll a labeled face. Accepts multipart 'image' and form field 'label'."""
    if not HAS_FR:
        return jsonify({'error': 'face_recognition not available on server; enable face_recognition in environment or use Docker with dlib compiled.'}), 501
    label = request.form.get('label') or request.args.get('label')
    if not label:
        return jsonify({'error': 'Missing label'}), 400
    img_bytes = _decode_image_from_request(request)
    if not img_bytes:
        return jsonify({'error': 'No image provided'}), 400
    try:
        arr = np.frombuffer(img_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        # convert BGR to RGB for face_recognition
        rgb = img[:, :, ::-1]
        encs = fr.face_encodings(rgb)
        if not encs:
            return jsonify({'error': 'No face found in image'}), 400
        enc = encs[0]
        face_db.setdefault(label, []).append(enc.tolist())
        save_face_db(face_db)
        return jsonify({'status': 'ok', 'label': label, 'count': len(face_db[label])})
    except Exception as e:
        print('Enroll error:', e)
        return jsonify({'error': str(e)}), 500


@app.route('/identify', methods=['POST'])
def identify():
    """Identify the primary face in the image against enrolled faces."""
    if not HAS_FR:
        return jsonify({'error': 'face_recognition not available on server; enable face_recognition in environment or use Docker with dlib compiled.'}), 501
    img_bytes = _decode_image_from_request(request)
    if not img_bytes:
        return jsonify({'error': 'No image provided'}), 400
    if not face_db:
        return jsonify({'error': 'No enrolled faces'}), 400
    try:
        arr = np.frombuffer(img_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        rgb = img[:, :, ::-1]
        encs = fr.face_encodings(rgb)
        if not encs:
            return jsonify({'error': 'No face found in image'}), 400
        query = encs[0]
        # compare to db
        best_label = None
        best_dist = None
        for label, enc_list in face_db.items():
            for known in enc_list:
                d = np.linalg.norm(np.array(known) - np.array(query))
                if best_dist is None or d < best_dist:
                    best_dist = d
                    best_label = label
        # threshold (tunable); typical 0.6
        threshold = 0.6
        if best_dist is not None and best_dist <= threshold:
            return jsonify({'label': best_label, 'distance': float(best_dist)})
        return jsonify({'label': None, 'distance': float(best_dist) if best_dist is not None else None})
    except Exception as e:
        print('Identify error:', e)
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 3003))
    print('Starting backend-py on port', port, 'HAS_CV=', HAS_CV)
    app.run(host='0.0.0.0', port=port)
