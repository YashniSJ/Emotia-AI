

// ==========================================
// EMOTIA - SPEECH EMOTION RECOGNITION
// ==========================================

const audioInput = document.getElementById("audioInput");
const fileName = document.getElementById("fileName");
const audioPreview = document.getElementById("audioPreview");
const analyseBtn = document.getElementById("analyseBtn");
const loading = document.getElementById("loading");
const result = document.getElementById("result");
const emotionResult = document.getElementById("emotionResult");
const emotionIcon = document.getElementById("emotionIcon");
const emotionName = document.getElementById("emotionName");
const emotionDescription = document.getElementById("emotionDescription");
const confidenceValue = document.getElementById("confidenceValue");
const confidenceFill = document.getElementById("confidenceFill");
const analyseAgainBtn = document.getElementById("analyseAgainBtn");
const errorMessage = document.getElementById("errorMessage");

// Microphone elements
const recordBtn = document.getElementById("recordBtn");
const stopRecordBtn = document.getElementById("stopRecordBtn");
const recordingStatus = document.getElementById("recordingStatus");
const recordingTimer = document.getElementById("recordingTimer");
const recordedAudioPreview = document.getElementById("recordedAudioPreview");

// Variables
let selectedAudio = null;
let uploadedAudioURL = null;
let recordedAudioURL = null;
let mediaRecorder = null;
let recordingStream = null;
let audioChunks = [];
let recordingInterval = null;
let recordingSeconds = 0;

// Waveform variables
let audioContext = null;
let analyser = null;
let microphoneSource = null;
let animationFrame = null;

// Emotion details
const emotionDetails = {
    Neutral: {
        icon: "😐",
        description: "Your voice sounds balanced and emotionally neutral."
    },
    Calm: {
        icon: "😌",
        description: "Your voice reflects a peaceful and relaxed tone."
    },
    Happy: {
        icon: "😊",
        description: "Your voice expresses happiness and positive energy."
    },
    Sad: {
        icon: "😢",
        description: "Your voice reflects sadness or a low emotional tone."
    },
    Angry: {
        icon: "😠",
        description: "Your voice contains patterns associated with anger."
    },
    Fearful: {
        icon: "😨",
        description: "Your voice contains patterns associated with fear."
    },
    Disgust: {
        icon: "🤢",
        description: "Your voice contains patterns associated with disgust."
    },
    Surprised: {
        icon: "😲",
        description: "Your voice reflects a surprised or unexpected tone."
    }
};

const emotionClasses = [
    "neutral", "calm", "happy", "sad",
    "angry", "fearful", "disgust", "surprised"
];

// ==========================================
// AUDIO UPLOAD
// ==========================================

audioInput.addEventListener("change", function () {

    const file = this.files[0];
    if (!file) return;

    const allowedExtensions = [
        "wav", "mp3", "ogg", "m4a", "webm"
    ];

    const extension = file.name.split(".").pop().toLowerCase();

    if (!allowedExtensions.includes(extension)) {
        showError("Please upload a WAV, MP3, OGG, M4A or WEBM audio file.");
        return;
    }

    selectedAudio = file;

    if (uploadedAudioURL) {
        URL.revokeObjectURL(uploadedAudioURL);
    }

    uploadedAudioURL = URL.createObjectURL(file);

    if (audioPreview) {
        audioPreview.src = uploadedAudioURL;
        audioPreview.hidden = false;
    }

    if (recordedAudioPreview) {
        recordedAudioPreview.hidden = true;
    }

    if (fileName) {
        fileName.textContent = file.name;
    }

    hideError();
    analyseBtn.disabled = false;
});

// ==========================================
// ANALYSE AUDIO
// ==========================================

analyseBtn.addEventListener("click", async function () {

    if (!selectedAudio) {
        showError("Please upload or record your voice first.");
        return;
    }

    const formData = new FormData();
    formData.append("audio", selectedAudio);

    analyseBtn.disabled = true;
    loading.hidden = false;
    result.hidden = true;
    hideError();

    try {

        const response = await fetch("https://emotia-ai.onrender.com/predict", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Emotion detection failed.");
        }

        displayEmotion(data);

    } catch (error) {

        console.error("Prediction error:", error);

        showError(
            error.message ||
            "Unable to connect to the Flask server. Please check whether it is running."
        );

    } finally {

        loading.hidden = true;
        analyseBtn.disabled = false;
    }
});

// ==========================================
// DISPLAY EMOTION RESULT
// ==========================================

function displayEmotion(data) {

    const emotion = data.emotion;
    const details = emotionDetails[emotion];

    if (!details) {
        showError("The server returned an unknown emotion.");
        return;
    }

    result.classList.remove(...emotionClasses);
    result.classList.add(emotion.toLowerCase());

    if (emotionIcon) {
        emotionIcon.textContent = details.icon;
    }

    if (emotionName) {
        emotionName.textContent = emotion;
    }

    if (emotionDescription) {
        emotionDescription.textContent = details.description;
    }

    const score = Number(data.confidence);

    if (confidenceValue && Number.isFinite(score)) {
        confidenceValue.textContent = score.toFixed(1) + "%";
    }

    if (confidenceFill && Number.isFinite(score)) {
        confidenceFill.style.width =
            Math.max(0, Math.min(100, score)) + "%";
    }

   // Keep the emoji and emotion name elements visible
// They are updated separately above.

    // Save successful analysis to history
    saveAnalysisToHistory({
        emotion: emotion,
        description: details.description,
        score: Number.isFinite(score) ? score : null,
        date: new Date().toISOString()
    });

    result.hidden = false;

    result.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

// ==========================================
// MICROPHONE RECORDING
// ==========================================

if (recordBtn) {

    recordBtn.addEventListener("click", async function () {

        try {

            recordingStream = await navigator.mediaDevices.getUserMedia({
                audio: true
            });

            audioChunks = [];

            mediaRecorder = new MediaRecorder(recordingStream);

            mediaRecorder.ondataavailable = function (event) {

                if (event.data.size > 0) {
                    audioChunks.push(event.data);
                }
            };

            mediaRecorder.onstop = function () {

                const audioBlob = new Blob(audioChunks, {
                    type: mediaRecorder.mimeType || "audio/webm"
                });

                const recordedFile = new File(
                    [audioBlob],
                    "emotia_recording.webm",
                    { type: "audio/webm" }
                );

                selectedAudio = recordedFile;

                if (recordedAudioURL) {
                    URL.revokeObjectURL(recordedAudioURL);
                }

                recordedAudioURL = URL.createObjectURL(audioBlob);

                if (recordedAudioPreview) {
                    recordedAudioPreview.src = recordedAudioURL;
                    recordedAudioPreview.hidden = false;
                }

                if (recordingStream) {

                    recordingStream.getTracks().forEach(track => {
                        track.stop();
                    });

                    recordingStream = null;
                }

                stopVoiceWave();

                if (analyseBtn) {
                    analyseBtn.disabled = false;
                }

                if (fileName) {
                    fileName.textContent = "Your recorded voice";
                }

                if (audioPreview) {
                    audioPreview.hidden = true;
                }
            };

            mediaRecorder.start();

            recordBtn.hidden = true;
            stopRecordBtn.hidden = false;
            recordingStatus.hidden = false;

            recordingSeconds = 0;
            updateTimer();

            recordingInterval = setInterval(() => {

                recordingSeconds++;
                updateTimer();

            }, 1000);

            startVoiceWave(recordingStream);

        } catch (error) {

            console.error("Microphone error:", error);

            showError(
                "Microphone access failed. Please allow microphone permission."
            );
        }
    });
}

// ==========================================
// STOP RECORDING
// ==========================================

if (stopRecordBtn) {

    stopRecordBtn.addEventListener("click", function () {

        if (mediaRecorder && mediaRecorder.state === "recording") {
            mediaRecorder.stop();
        }

        clearInterval(recordingInterval);

        recordingStatus.hidden = true;
        stopRecordBtn.hidden = true;
        recordBtn.hidden = false;
    });
}

// ==========================================
// RECORDING TIMER
// ==========================================

function updateTimer() {

    const minutes = Math.floor(recordingSeconds / 60);
    const seconds = recordingSeconds % 60;

    if (recordingTimer) {

        recordingTimer.textContent =
            String(minutes).padStart(2, "0") + ":" +
            String(seconds).padStart(2, "0");
    }
}

// ==========================================
// LIVE VOICE WAVEFORM
// ==========================================

async function startVoiceWave(stream) {

    const bars = document.querySelectorAll(".voice-wave span");

    if (!bars.length) return;

    try {

        audioContext = new (
            window.AudioContext || window.webkitAudioContext
        )();

        if (audioContext.state === "suspended") {
            await audioContext.resume();
        }

        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;

        microphoneSource =
            audioContext.createMediaStreamSource(stream);

        microphoneSource.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);

        function animateWave() {

            if (!analyser) return;

            analyser.getByteTimeDomainData(timeData);

            let sum = 0;

            for (const value of timeData) {

                const normalized = (value - 128) / 128;
                sum += normalized * normalized;
            }

            const rms = Math.sqrt(sum / timeData.length);
            const level = Math.min(1, rms * 5);

            bars.forEach((bar, index) => {

                const variation =
                    0.5 + Math.abs(Math.sin(index * 1.4)) * 0.5;

                const height = 6 + level * 49 * variation;

                bar.style.height = height + "px";
            });

            animationFrame = requestAnimationFrame(animateWave);
        }

        animateWave();

    } catch (error) {

        console.error("Waveform error:", error);
    }
}

function stopVoiceWave() {

    if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }

    if (microphoneSource) {
        microphoneSource.disconnect();
        microphoneSource = null;
    }

    if (audioContext) {
        audioContext.close().catch(() => {});
        audioContext = null;
    }

    analyser = null;

    document.querySelectorAll(".voice-wave span").forEach(bar => {
        bar.style.height = "15px";
    });
}

// ==========================================
// ANALYSE ANOTHER VOICE / RESET
// ==========================================

if (analyseAgainBtn) {

    analyseAgainBtn.addEventListener("click", function () {

        selectedAudio = null;

        if (audioInput) {
            audioInput.value = "";
        }

        if (uploadedAudioURL) {
            URL.revokeObjectURL(uploadedAudioURL);
            uploadedAudioURL = null;
        }

        if (recordedAudioURL) {
            URL.revokeObjectURL(recordedAudioURL);
            recordedAudioURL = null;
        }

        if (audioPreview) {

            audioPreview.pause();
            audioPreview.removeAttribute("src");
            audioPreview.hidden = true;
        }

        if (recordedAudioPreview) {

            recordedAudioPreview.pause();
            recordedAudioPreview.removeAttribute("src");
            recordedAudioPreview.hidden = true;
        }

        if (fileName) {
            fileName.textContent = "";
        }

        clearInterval(recordingInterval);

        if (mediaRecorder && mediaRecorder.state === "recording") {
            mediaRecorder.stop();
        }

        if (recordingStream) {

            recordingStream.getTracks().forEach(track => {
                track.stop();
            });

            recordingStream = null;
        }

        stopVoiceWave();

        if (recordBtn) recordBtn.hidden = false;
        if (stopRecordBtn) stopRecordBtn.hidden = true;
        if (recordingStatus) recordingStatus.hidden = true;

        recordingSeconds = 0;

        if (recordingTimer) {
            recordingTimer.textContent = "00:00";
        }

        result.hidden = true;
        result.classList.remove(...emotionClasses);

        if (confidenceFill) {
            confidenceFill.style.width = "0%";
        }

        if (confidenceValue) {
            confidenceValue.textContent = "0%";
        }

        if (analyseBtn) {
            analyseBtn.disabled = true;
        }

        hideError();

        document.getElementById("detect")?.scrollIntoView({
            behavior: "smooth"
        });
    });
}

// ==========================================
// ERROR HANDLING
// ==========================================

function showError(message) {

    if (errorMessage) {

        errorMessage.textContent = message;
        errorMessage.hidden = false;

    } else {

        alert(message);
    }
}

function hideError() {

    if (errorMessage) {

        errorMessage.textContent = "";
        errorMessage.hidden = true;
    }
}

// ==========================================
// EMOTION ANALYSIS HISTORY
// ==========================================

const HISTORY_STORAGE_KEY = "emotia_analysis_history";
const MAX_HISTORY_ITEMS = 10;

function getAnalysisHistory() {

    try {

        const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];

        return Array.isArray(parsed) ? parsed : [];

    } catch (error) {

        console.error("Could not read Emotia history:", error);
        return [];
    }
}

function saveAnalysisToHistory(entry) {

    const history = getAnalysisHistory();

    history.unshift(entry);

    try {

        localStorage.setItem(
            HISTORY_STORAGE_KEY,
            JSON.stringify(history.slice(0, MAX_HISTORY_ITEMS))
        );

    } catch (error) {

        console.error("Could not save Emotia history:", error);

        showError(
            "Your analysis worked, but the browser could not save its history."
        );
    }

    renderAnalysisHistory();
}


function createAnalysisHistoryPanel() {

    if (!result || document.getElementById("analysisHistoryPanel")) {
        return;
    }

    const detectSection = document.getElementById("detect");

    if (!detectSection) {
        console.error("Detect section not found.");
        return;
    }

    const panel = document.createElement("section");

    panel.id = "analysisHistoryPanel";
    panel.className = "analysis-history-panel";

    panel.innerHTML = `
        <div class="history-heading">
            <div>
                <p class="history-eyebrow">YOUR ACTIVITY</p>
                <h2>Recent Analysis History</h2>
                <p class="history-subtitle">
                    Your latest 10 voice emotion results, saved on this device.
                </p>
            </div>

            <button
                type="button"
                id="clearHistoryBtn"
                class="clear-history-btn">
                Clear History
            </button>
        </div>

        <div id="analysisHistoryList" class="analysis-history-list"></div>
    `;

    // Place History immediately after Detect Emotion
    detectSection.insertAdjacentElement("afterend", panel);

    // Place Dashboard immediately after History
    createEmotionDashboard();

    document.getElementById("clearHistoryBtn")
        .addEventListener("click", function () {

            if (getAnalysisHistory().length === 0) return;

            if (confirm("Are you sure you want to clear your Emotia analysis history?")) {
                localStorage.removeItem(HISTORY_STORAGE_KEY);
                renderAnalysisHistory();
            }
        });
}


// Display saved history
function renderAnalysisHistory() {

    const list = document.getElementById("analysisHistoryList");

    if (!list) return;

    const history = getAnalysisHistory();

list.replaceChildren();
renderEmotionDashboard();

    if (history.length === 0) {

        const empty = document.createElement("p");

        empty.className = "history-empty";

        empty.textContent =
            "No analysis history yet. Analyse a voice to see your results here.";

        list.appendChild(empty);

        return;
    }

    history.forEach(entry => {

        const row = document.createElement("article");
        row.className = "history-item";

        const main = document.createElement("div");
        main.className = "history-item-main";

        const title = document.createElement("h3");

        const details = emotionDetails[entry.emotion];

        title.textContent =
            `${details ? details.icon + " " : ""}${entry.emotion || "Unknown"}`;

        const description = document.createElement("p");

        description.textContent =
            entry.description || "Emotion analysis completed.";

        const date = document.createElement("time");

        const parsedDate = new Date(entry.date);

        date.textContent = Number.isNaN(parsedDate.getTime())
            ? "Date unavailable"
            : parsedDate.toLocaleString();

        main.append(title, description, date);

        const score = document.createElement("span");

        score.className = "history-score";

        score.textContent =
            entry.score === null || entry.score === undefined
                ? "Score unavailable"
                : `SVM score: ${Number(entry.score).toFixed(1)}%`;

        row.append(main, score);

        list.appendChild(row);
    });
}




// ==========================================
// DOWNLOAD EMOTION REPORT
// ==========================================

const downloadReportBtn =
    document.getElementById("downloadReportBtn");

if (downloadReportBtn) {

    downloadReportBtn.addEventListener("click", function () {

        const emotion = emotionName.textContent;
        const description = emotionDescription.textContent;
        const score = confidenceValue.textContent;
        const date = new Date().toLocaleString();

        const report = `
EMOTIA - SPEECH EMOTION ANALYSIS REPORT
========================================

Detected Emotion: ${emotion}

Description: ${description}

Relative SVM Score: ${score}

Date & Time: ${date}

----------------------------------------
Note: The SVM score is not a calibrated
probability of emotion correctness.

Generated by Emotia.
`;

        const blob = new Blob([report], {
            type: "text/plain"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "Emotia_Emotion_Report.txt";

        link.click();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    });
}

// ==========================================
// EMOTIA - EMOTION INSIGHTS DASHBOARD
// ==========================================

const dashboardEmotions = [
    { name: "Neutral", icon: "😐", color: "#8da0ff" },
    { name: "Calm", icon: "😌", color: "#65e6c4" },
    { name: "Happy", icon: "😊", color: "#ffd166" },
    { name: "Sad", icon: "😢", color: "#65baff" },
    { name: "Angry", icon: "😠", color: "#ff5b70" },
    { name: "Fearful", icon: "😨", color: "#b58aff" },
    { name: "Disgust", icon: "🤢", color: "#a5d66d" },
    { name: "Surprised", icon: "😲", color: "#ff9cdb" }
];

// Create dashboard section
function createEmotionDashboard() {

    if (document.getElementById("emotionDashboard")) {
        return;
    }

    const historyPanel = document.getElementById("analysisHistoryPanel");

    if (!historyPanel) return;

    const dashboard = document.createElement("section");

    dashboard.id = "emotionDashboard";
    dashboard.className = "emotion-dashboard";

    dashboard.innerHTML = `
        <div class="dashboard-heading">
            <p class="dashboard-eyebrow">YOUR EMOTION OVERVIEW</p>
            <h2>Emotion <span>Insights</span></h2>
            <p>Explore patterns from your saved voice analyses.</p>
        </div>

        <div class="dashboard-stats">

            <article class="dashboard-stat">
                <span class="dashboard-stat-icon">🎙️</span>
                <div>
                    <p>Total Analyses</p>
                    <h3 id="totalAnalyses">0</h3>
                </div>
            </article>

            <article class="dashboard-stat">
                <span class="dashboard-stat-icon">💜</span>
                <div>
                    <p>Most Detected Emotion</p>
                    <h3 id="mostDetectedEmotion">—</h3>
                </div>
            </article>

        </div>

        <div class="distribution-card">
            <h3>Emotion Distribution</h3>
            <p class="distribution-subtitle">
                Number of times each emotion appeared in your saved history.
            </p>

            <div id="emotionDistribution"></div>
        </div>

        <p class="dashboard-note">
            Insights are based on your latest 10 saved analyses on this device.
        </p>
    `;

    historyPanel.insertAdjacentElement("afterend", dashboard);

    renderEmotionDashboard();
}

// Update dashboard from saved history
function renderEmotionDashboard() {

    const totalElement = document.getElementById("totalAnalyses");
    const mostElement = document.getElementById("mostDetectedEmotion");
    const distributionElement = document.getElementById("emotionDistribution");

    if (!totalElement || !mostElement || !distributionElement) {
        return;
    }

    const history = getAnalysisHistory();

    const counts = {};

    dashboardEmotions.forEach(emotion => {
        counts[emotion.name] = 0;
    });

    history.forEach(entry => {
        if (Object.prototype.hasOwnProperty.call(counts, entry.emotion)) {
            counts[entry.emotion]++;
        }
    });

    totalElement.textContent = history.length;

    const highestCount = Math.max(0, ...Object.values(counts));

    if (history.length === 0 || highestCount === 0) {
        mostElement.textContent = "—";
    } else {
        const mostDetected = dashboardEmotions.find(
            emotion => counts[emotion.name] === highestCount
        );

        mostElement.textContent =
            `${mostDetected.icon} ${mostDetected.name}`;
    }

    distributionElement.replaceChildren();

    if (history.length === 0) {

        const empty = document.createElement("p");
        empty.className = "dashboard-empty";
        empty.textContent =
            "No insights yet. Analyse your first voice to build your dashboard.";

        distributionElement.appendChild(empty);
        return;
    }

    dashboardEmotions.forEach(emotion => {

        const count = counts[emotion.name];
        const percentage = (count / history.length) * 100;

        const row = document.createElement("div");
        row.className = "distribution-row";

        const label = document.createElement("div");
        label.className = "distribution-label";

        const name = document.createElement("span");
        name.textContent = `${emotion.icon} ${emotion.name}`;

        const number = document.createElement("strong");
        number.textContent = `${count} (${percentage.toFixed(0)}%)`;

        label.append(name, number);

        const track = document.createElement("div");
        track.className = "distribution-track";

        const fill = document.createElement("div");
        fill.className = "distribution-fill";
        fill.style.width = `${percentage}%`;
        fill.style.background = emotion.color;

        track.appendChild(fill);
        row.append(label, track);

        distributionElement.appendChild(row);
    });
}
// Initialize Emotia History and Dashboard
createAnalysisHistoryPanel();
renderAnalysisHistory();
