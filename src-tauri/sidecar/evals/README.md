# Local answer evaluation

Run this opt-in regression set against the configured local Ollama model:

```powershell
$env:OLLAMA_MODEL = "llama3.2:3b"
python src-tauri/sidecar/evals/evaluate.py
```

The evaluator checks expected answer terms, source grounding, fallback rate, and
latency. It prints only case IDs and aggregate scores, never questions or model
answers. Pull the selected Ollama model before running it. Add synthetic cases
when changing prompt, retrieval, or model configuration; do not add client data.
