/* ==========================================
   J.A.R.V.I.S. 4.0
   Voice + Memory + Research + Permissions
========================================== */

const JARVIS = {
    memory: JSON.parse(localStorage.getItem("jarvis_memory") || "{}"),
    history: JSON.parse(localStorage.getItem("jarvis_history") || "[]"),

    location: null,
    recognition: null,
    speaking: true,
    listening: false,
    busy: false,
    requestController: null,

    $: id => document.getElementById(id),

    init() {
        this.bindEvents();
        this.restoreHistory();
        this.setupSpeech();
        this.updateMemoryStatus();

        if ("speechSynthesis" in window) {
            speechSynthesis.getVoices();
        }

        this.setStatus("SYSTEM ONLINE");
    },

    bindEvents() {
        this.$("send-button").addEventListener("click", () => this.send());

        this.$("user-input").addEventListener("keydown", event => {
            if (event.key === "Enter") this.send();
        });

        this.$("voice-button").addEventListener("click", () => {
            this.startListening();
        });

        this.$("clear-chat").addEventListener("click", () => {
            this.clearHistory();
        });

        this.$("enable-mic").addEventListener("click", () => {
            this.enableMicrophone();
        });

        this.$("enable-location").addEventListener("click", () => {
            this.enableLocation();
        });

        this.$("speech-toggle").addEventListener("click", () => {
            this.speaking = !this.speaking;

            this.$("speech-toggle").textContent =
                this.speaking ? "SPEAKING: ON" : "SPEAKING: OFF";

            if (!this.speaking) this.stopSpeaking();
        });

        this.$("stop-speaking").addEventListener("click", () => {
            this.stopSpeaking();
        });
    },

    setStatus(text) {
        this.$("system-status").textContent = text;
    },

    save() {
        localStorage.setItem(
            "jarvis_memory",
            JSON.stringify(this.memory)
        );

        localStorage.setItem(
            "jarvis_history",
            JSON.stringify(this.history)
        );

        this.updateMemoryStatus();
    },

    updateMemoryStatus() {
        this.$("memory-status").textContent = "ACTIVE";
    },

    restoreHistory() {
        if (!this.history.length) return;

        const container = this.$("chat-messages");
        container.innerHTML = "";

        this.history.slice(-50).forEach(message => {
            this.addMessage(message.role, message.text, false);
        });
    },

    addMessage(role, text, save = true, sources = []) {
        const container = this.$("chat-messages");

        const message = document.createElement("div");
        message.className = role === "user"
            ? "message user-message"
            : "message jarvis-message";

        const avatar = document.createElement("div");
        avatar.className = "message-avatar";
        avatar.textContent = role === "user" ? "U" : "J";

        const content = document.createElement("div");
        content.className = "message-content";

        const sender = document.createElement("span");
        sender.className = "sender";
        sender.textContent = role === "user" ? "YOU" : "JARVIS";

        const paragraph = document.createElement("p");
        paragraph.textContent = text;

        content.appendChild(sender);
        content.appendChild(paragraph);

        sources.forEach(source => {
            const link = document.createElement("a");
            link.href = source.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "↗ " + source.title;
            link.className = "source-link";
            content.appendChild(link);
        });

        message.appendChild(avatar);
        message.appendChild(content);

        container.appendChild(message);
        container.scrollTop = container.scrollHeight;

        if (save) {
            this.history.push({ role, text });
            this.history = this.history.slice(-100);
            this.save();
        }
    },

    clearHistory() {
        if (!confirm("Clear your conversation history?")) return;

        this.history = [];
        this.$("chat-messages").innerHTML = "";
        this.save();
        this.stopSpeaking();
    },

    /* ======================================
       VOICE OUTPUT
    ====================================== */

    setupSpeech() {
        if (!("speechSynthesis" in window)) {
            this.$("voice-status").textContent = "VOICE OUTPUT UNAVAILABLE";
            return;
        }

        speechSynthesis.onvoiceschanged = () => {
            speechSynthesis.getVoices();
        };
    },

    speak(text) {
        if (!this.speaking || !("speechSynthesis" in window)) return;

        this.stopSpeaking();

        const cleanText = text
            .replace(/https?:\/\/\S+/g, "")
            .replace(/[◈⌘◎△]/g, "")
            .slice(0, 1000);

        const utterance = new SpeechSynthesisUtterance(cleanText);

        utterance.lang = "en-US";
        utterance.rate = 0.95;
        utterance.pitch = 0.9;
        utterance.volume = 1;

        const voices = speechSynthesis.getVoices();

        const preferredVoice = voices.find(v =>
            v.lang === "en-US" && /Samantha|Ava|Alex/i.test(v.name)
        ) || voices.find(v => v.lang.startsWith("en"));

        if (preferredVoice) {
            utterance.voice = preferredVoice;
        }

        utterance.onstart = () => {
            this.$("voice-status").textContent = "JARVIS SPEAKING";
        };

        utterance.onend = () => {
            this.$("voice-status").textContent = "VOICE STANDBY";
        };

        utterance.onerror = () => {
            this.$("voice-status").textContent = "VOICE STANDBY";
        };

        speechSynthesis.speak(utterance);
    },

    stopSpeaking() {
        if ("speechSynthesis" in window) {
            speechSynthesis.cancel();
        }

        this.$("voice-status").textContent = "VOICE STANDBY";
    },

    /* ======================================
       MICROPHONE PERMISSION
    ====================================== */

    async enableMicrophone() {
        if (!navigator.mediaDevices ||
            !navigator.mediaDevices.getUserMedia) {
            this.$("mic-permission-status").textContent =
                "Use HTTPS and a supported browser";
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true
            });

            stream.getTracks().forEach(track => track.stop());

            this.$("mic-permission-status").textContent = "PERMISSION GRANTED";
            this.$("enable-mic").textContent = "MICROPHONE ENABLED";

            this.setupRecognition();

        } catch (error) {
            this.$("mic-permission-status").textContent =
                "Permission denied or unavailable";

            console.error("Microphone:", error);
        }
    },

    setupRecognition() {
        const SpeechRecognition =
            window.SpeechRecognition ||
            window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            this.$("voice-status").textContent =
                "SPEECH RECOGNITION NOT SUPPORTED";
            return;
        }

        this.recognition = new SpeechRecognition();

        this.recognition.lang = "en-US";
        this.recognition.continuous = false;
        this.recognition.interimResults = false;

        this.recognition.onstart = () => {
            this.listening = true;
            this.$("voice-status").textContent = "LISTENING...";
            this.$("voice-button").classList.add("active");
        };

        this.recognition.onresult = event => {
            const transcript =
                event.results[0][0].transcript;

            this.$("user-input").value = transcript;

            this.stopListening();
            this.send();
        };

        this.recognition.onerror = event => {
            this.$("voice-status").textContent =
                "VOICE ERROR: " + event.error.toUpperCase();

            this.listening = false;
            this.$("voice-button").classList.remove("active");
        };

        this.recognition.onend = () => {
            this.listening = false;
            this.$("voice-button").classList.remove("active");

            if (this.$("voice-status").textContent === "LISTENING...") {
                this.$("voice-status").textContent = "VOICE STANDBY";
            }
        };
    },

    startListening() {
        if (!this.recognition) {
            this.setupRecognition();
        }

        if (!this.recognition) {
            this.$("voice-status").textContent =
                "ENABLE MICROPHONE FIRST";
            return;
        }

        if (this.listening) {
            this.stopListening();
            return;
        }

        try {
            this.recognition.start();
        } catch (error) {
            this.$("voice-status").textContent =
                "MICROPHONE BUSY";
        }
    },

    stopListening() {
        if (this.recognition && this.listening) {
            this.recognition.stop();
        }

        this.listening = false;
        this.$("voice-button").classList.remove("active");
    },

    /* ======================================
       LOCATION
    ====================================== */

    enableLocation() {
        if (!navigator.geolocation) {
            this.$("location-permission-status").textContent =
                "Location unavailable";
            return;
        }

        this.$("location-permission-status").textContent =
            "REQUESTING PERMISSION...";

        navigator.geolocation.getCurrentPosition(
            position => {
                this.location = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                };

                localStorage.setItem(
                    "jarvis_location",
                    JSON.stringify(this.location)
                );

                this.$("location-permission-status").textContent =
                    "LOCATION ENABLED";

                this.$("enable-location").textContent =
                    "LOCATION ENABLED";
            },

            error => {
                this.$("location-permission-status").textContent =
                    error.code === 1
                        ? "PERMISSION DENIED"
                        : "LOCATION UNAVAILABLE";
            },

            {
                enableHighAccuracy: false,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    },

    async getWeather() {
        if (!this.location) {
            const saved = localStorage.getItem("jarvis_location");

            if (saved) {
                this.location = JSON.parse(saved);
            }
        }

        if (!this.location) {
            return "Please enable location access first.";
        }

        const { latitude, longitude } = this.location;

        const url =
            `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m`;

        const data = await this.fetchJSON(url);

        if (!data.current) {
            throw new Error("Weather information unavailable.");
        }

        const w = data.current;

        return `The current temperature is ${w.temperature_2m} degrees Celsius. It feels like ${w.apparent_temperature} degrees. Humidity is ${w.relative_humidity_2m} percent, and wind speed is ${w.wind_speed_10m} kilometres per hour.`;
    },

    /* ======================================
       RESEARCH ENGINE
    ====================================== */

    async fetchJSON(url, timeout = 10000) {
        const controller = new AbortController();

        const timer = setTimeout(() => controller.abort(), timeout);

        try {
            const response = await fetch(url, {
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error("Network request failed.");
            }

            return await response.json();

        } finally {
            clearTimeout(timer);
        }
    },

    normalize(text) {
        return text
            .toLowerCase()
            .replace(/\b(ur)\b/g, "your")
            .replace(/\bu\b/g, "you")
            .replace(/\br\b/g, "are")
            .replace(/\bpls\b|\bplz\b/g, "please")
            .replace(/\bthx\b/g, "thanks")
            .replace(/\babt\b/g, "about")
            .replace(/\bwanna\b/g, "want to")
            .replace(/\bgonna\b/g, "going to")
            .replace(/\bidk\b/g, "I don't know")
            .replace(/\btbh\b/g, "to be honest")
            .replace(/\bimo\b/g, "in my opinion")
            .replace(/\bwtf\b/g, "what the hell")
            .replace(/\bomg\b/g, "oh my god")
            .replace(/\bcuz\b|\bcoz\b/g, "because")
            .trim();
    },

    async research(question) {
        const url =
            "https://en.wikipedia.org/w/api.php?" +
            new URLSearchParams({
                action: "query",
                list: "search",
                srsearch: question,
                srlimit: "5",
                format: "json",
                origin: "*"
            });

        const data = await this.fetchJSON(url);

        const results = data.query?.search || [];

        if (!results.length) {
            return null;
        }

        const summaries = await Promise.all(
            results.slice(0, 3).map(async result => {
                try {
                    const title = result.title;

                    const summaryURL =
                        "https://en.wikipedia.org/api/rest_v1/page/summary/" +
                        encodeURIComponent(title);

                    const article = await this.fetchJSON(summaryURL);

                    return {
                        title: article.title || title,
                        extract: article.extract || "",
                        url: article.content_urls?.desktop?.page ||
                            "https://en.wikipedia.org/wiki/" +
                            encodeURIComponent(title.replace(/ /g, "_"))
                    };

                } catch (error) {
                    return null;
                }
            })
        );

        return summaries.filter(item => item && item.extract);
    },

    googleLink(question) {
        return "https://www.google.com/search?q=" +
            encodeURIComponent(question);
    },

    /* ======================================
       MEMORY
    ====================================== */

    remember(question) {
        const match = question.match(
            /remember that (.+?) is (.+)/i
        );

        if (match) {
            this.memory[match[1].trim()] = match[2].trim();
            this.save();

            return `Understood. I'll remember that ${match[1]} is ${match[2]}.`;
        }

        const recall = question.match(
            /what do you remember about (.+)/i
        );

        if (recall) {
            const key = recall[1].trim();

            return this.memory[key]
                ? `${key} is ${this.memory[key]}.`
                : `I don't have anything stored about ${key} yet.`;
        }

        if (/what do you remember/i.test(question)) {
            const entries = Object.entries(this.memory);

            if (!entries.length) {
                return "My personal memory is currently empty.";
            }

            return "Here is what I remember: " +
                entries.map(([key, value]) =>
                    `${key} is ${value}`
                ).join(". ");
        }

        return null;
    },

    /* ======================================
       RESPONSE ENGINE
    ====================================== */

    async think(rawQuestion) {
        const question = this.normalize(rawQuestion);

        if (/^(hi|hello|hey|yo|what's up|whats up)\b/i.test(question)) {
            return {
                text: "Hello. All systems are operational. What can I do for you?",
                sources: []
            };
        }

        if (/who are you|your name/i.test(question)) {
            return {
                text: "I am JARVIS, your personal intelligence system. I am here to research, organize information, and assist you.",
                sources: []
            };
        }

        if (/what time is it/i.test(question)) {
            return {
                text: "The current time is " +
                    new Date().toLocaleTimeString(),
                sources: []
            };
        }

        if (/what date is it|today's date/i.test(question)) {
            return {
                text: "Today is " +
                    new Date().toLocaleDateString(),
                sources: []
            };
        }

        if (/weather|temperature outside|how hot is it/i.test(question)) {
            return {
                text: await this.getWeather(),
                sources: []
            };
        }

        const memoryResponse = this.remember(question);

        if (memoryResponse) {
            return {
                text: memoryResponse,
                sources: []
            };
        }

        if (/^what about (it|that|them|him|her|there)\??$/i.test(question)) {
            const previous = this.history
                .filter(item => item.role === "user")
                .slice(-2, -1)[0];

            if (previous) {
                return this.research(previous.text);
            }
        }

        const results = await this.research(question);

        if (results && results.length) {
            const first = results[0];

            let answer =
                `Here is what I found about ${first.title}.\n\n` +
                first.extract;

            if (results.length > 1) {
                answer += "\n\nAdditional information is available from the other sources below.";
            }

            return {
                text: answer,
                sources: results.map(item => ({
                    title: item.title,
                    url: item.url
                }))
            };
        }

        return {
            text:
                "I couldn't retrieve reliable information for that question. " +
                "You can try a more specific question or search Google directly.",
            sources: [{
                title: "Search Google",
                url: this.googleLink(rawQuestion)
            }]
        };
    },

    /* ======================================
       CHAT
    ====================================== */

    async send() {
        const input = this.$("user-input");
        const question = input.value.trim();

        if (!question || this.busy) return;

        input.value = "";

        this.addMessage("user", question);

        this.busy = true;
        this.setStatus("PROCESSING");
        this.$("subtitle").textContent = "Processing your request...";

        try {
            const result = await this.think(question);

            this.addMessage(
                "jarvis",
                result.text,
                true,
                result.sources || []
            );

            this.speak(result.text);

        } catch (error) {
            console.error(error);

            this.addMessage(
                "jarvis",
                "I encountered a problem retrieving that information. My communication systems remain online. Please try again."
            );

        } finally {
            this.busy = false;
            this.setStatus("SYSTEM ONLINE");
            this.$("subtitle").textContent =
                "All systems operational. How may I assist you?";
        }
    }
};

document.addEventListener("DOMContentLoaded", () => {
    JARVIS.init();
});

/* J.A.R.V.I.S. brain: runs an AI model inside the browser (no API key).
   This part is added to jarvis.js. */
(() => {
    const MODEL = "Llama-3.2-1B-Instruct-q4f32_1-MLC";
    const basicThink = JARVIS.think.bind(JARVIS);
    let engine = null;
    let loading = false;

    // Things your own code already does well
    const COMMAND = /what time is it|what date is it|today's date|weather|temperature outside|how hot is it|remember that .+ is .+|what do you remember/i;

    async function loadBrain() {
        const status = document.getElementById("brain-status");
        if (engine || loading) return;
        if (!navigator.gpu) {
            status.textContent = "This browser has no WebGPU. Try a new Chrome or Edge.";
            return;
        }
        loading = true;
        status.textContent = "Loading... first time is a large download";
        try {
            const webllm = await import("https://esm.run/@mlc-ai/web-llm");
            engine = await webllm.CreateMLCEngine(MODEL, {
                initProgressCallback: p => { status.textContent = p.text; }
            });
            status.textContent = "AI BRAIN READY";
        } catch (error) {
            console.error(error);
            status.textContent = "Load failed: " + error.message;
        } finally {
            loading = false;
        }
    }

    JARVIS.think = async function (rawQuestion) {
        if (!engine || COMMAND.test(rawQuestion)) {
            const result = await basicThink(rawQuestion);
            // "what about it" returns a list in jarvis.js, so format it
            if (result === null || Array.isArray(result)) {
                return {
                    text: result?.[0]?.extract || "I found nothing about that.",
                    sources: result || []
                };
            }
            return result;
        }

        const system = "You are JARVIS, a friendly and helpful assistant. " +
            "Answer clearly and briefly. If you do not know, say so. " +
            "Facts the user asked you to remember: " + JSON.stringify(this.memory);

        // history already ends with the new question
        const recent = this.history.slice(-10).map(m => ({
            role: m.role === "user" ? "user" : "assistant",
            content: m.text
        }));

        const reply = await engine.chat.completions.create({
            messages: [{ role: "system", content: system }, ...recent],
            temperature: 0.7,
            max_tokens: 400
        });

        return { text: reply.choices[0].message.content, sources: [] };
    };

    document.getElementById("load-brain").addEventListener("click", loadBrain);
})();
