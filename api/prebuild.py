import modal

from modal_app import GPU, MODELS_DIR, gpu_image, models_volume

app = modal.App("ata-prebuild")


@app.function(image=gpu_image, gpu=GPU, volumes={MODELS_DIR: models_volume}, timeout=3600)
def warm_models() -> str:
    import torch
    import whisperx

    whisperx.load_model("large-v3", "cuda", compute_type="float16", language="pt", download_root=f"{MODELS_DIR}/whisper")
    whisperx.load_align_model(language_code="pt", device="cuda")
    models_volume.commit()
    return f"torch {torch.__version__}, cuda {torch.version.cuda}, gpu {torch.cuda.get_device_name(0)}"


@app.local_entrypoint()
def main() -> None:
    print(warm_models.remote())
