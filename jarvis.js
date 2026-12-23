/* J.A.R.V.I.S. brain: AI agent that runs in the browser (no API key) */
(() => {
    const MODEL = "Llama-3.2-1B-Instruct-q4f32_1-MLC";
    const basicThink = JARVIS.think.bind(JARVIS);
    const status = document.getElementById("brain-status");
    let engine = null;
    let loading = null;

    const COMMAND = /what time is it|what date is it|today's date|weather|temperature outside|how hot is it|remember that .+ is .+|what do you remember/i;
    const TASK = /\b(research|search|find|look up|explain|tell me about|information about|who is|who was|what is|what are|history of)\b/i;

    function loadBrain() {
        if (engine) return Promise.resolve();
        if (loading) return loading;
        loading = (async () => {
            try {
                if (!navigator.gpu) throw new Error("This browser has no WebGPU.");
                status.textContent = "Loading AI brain...";
                const webllm = await import("https://esm.run/@mlc-ai/web-llm");
                engine = await webllm.CreateMLCEngine(MODEL, {
                    initProgressCallback: p => { status.textContent = p.text; }
                });
                status.textContent = "AI BRAIN READY";
            } catch (error) {
                console.error(error);
                status.textContent = "AI brain failed: " + error.message;
                loading = null;
            }
        })();
        return loading;
    }

    async function ask(system, messages, temperature = 0.3) {
        const reply = await engine.chat.completions.create({
            messages: [{ role: "system", content: system }, ...messages],
            temperature,
            max_tokens: 500
        });
        return reply.choices[0].message.content.trim();
    }

    JARVIS.think = async function (question) {
        if (COMMAND.test(question)) return basicThink(question);

        await loadBrain();
        if (!engine) return { text: status.textContent, sources: [] };

        // earlier messages, without the new question
        const past = this.history.slice(-7, -1).map(m => ({
            role: m.role === "user" ? "user" : "assistant",
            content: m.text
        }));

        const system = "You are JARVIS, a professional AI agent. Do what the user asks. " +
            "Be clear and short. Never invent facts. If you are not sure, say so. " +
            "Saved facts: " + JSON.stringify(this.memory);

        const now = { role: "user", content: question };

        if (!TASK.test(question)) {
            return { text: await ask(system, [...past, now]), sources: [] };
        }

        // Agent steps: confirm, research, answer
        this.addMessage("jarvis", `Right, your task is: "${question}". I am researching it now.`);

        let sources = [];
        try {
            const topic = await ask(
                "Reply with only a short search topic for the request. No other words.",
                [...past, now], 0
            );
            sources = await this.research(topic) || [];
        } catch (error) {
            console.error(error);
        }

        if (!sources.length) {
            const text = await ask(system, [...past, now]);
            return { text: "I found no sources, so please check this answer.\n\n" + text, sources: [] };
        }

        const notes = sources.map(s => `${s.title}: ${s.extract}`).join("\n\n");
        const text = await ask(system, [...past, {
            role: "user",
            content: `Notes:\n${notes}\n\nTask: ${question}\n` +
                "Answer using only the notes. If they do not answer it, say that."
        }]);

        return { text, sources };
    };

    document.getElementById("load-brain").addEventListener("click", loadBrain);
    loadBrain();
})();
