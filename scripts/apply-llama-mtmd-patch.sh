#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SUBMODULE_DIR="$ROOT_DIR/llama.cpp"
EXPECTED_REV="d4adfb478e8f217a971686ed37a8cedd7c9cc7dd"

if [[ ! -d "$SUBMODULE_DIR/.git" && ! -f "$SUBMODULE_DIR/.git" ]]; then
  echo "llama.cpp submodule is missing; initialize submodules first." >&2
  exit 2
fi

actual_rev="$(git -C "$SUBMODULE_DIR" rev-parse HEAD)"
if [[ "$actual_rev" != "$EXPECTED_REV" ]]; then
  echo "Unexpected llama.cpp revision: $actual_rev (expected $EXPECTED_REV)." >&2
  exit 3
fi

python3 - "$SUBMODULE_DIR" <<'PY'
from pathlib import Path
import sys

root = Path(sys.argv[1])
gradle = root / "examples/llama.android/lib/build.gradle.kts"
cmake = root / "examples/llama.android/lib/src/main/cpp/CMakeLists.txt"

def replace_once(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    if new in text:
        return
    if text.count(old) != 1:
        raise SystemExit(f"Expected exactly one source block in {path}: {old!r}")
    path.write_text(text.replace(old, new, 1), encoding="utf-8")

replace_once(
    gradle,
    '                arguments += "-DLLAMA_BUILD_COMMON=ON"\n',
    '                arguments += "-DLLAMA_BUILD_COMMON=ON"\n'
    '                arguments += "-DLLAMA_BUILD_MTMD=ON"\n',
)
replace_once(
    cmake,
    '        ${LLAMA_SRC}/ggml/src)\n',
    '        ${LLAMA_SRC}/ggml/src\n'
    '        ${LLAMA_SRC}/tools/mtmd)\n',
)
replace_once(
    cmake,
    '        llama\n',
    '        llama\n'
    '        mtmd\n',
)


# Extend the pinned Android sample with a real mtmd image path.
api = root / "examples/llama.android/lib/src/main/java/com/arm/aichat/InferenceEngine.kt"
impl = root / "examples/llama.android/lib/src/main/java/com/arm/aichat/internal/InferenceEngineImpl.kt"
native = root / "examples/llama.android/lib/src/main/cpp/ai_chat.cpp"

replace_once(api,
    '    fun sendUserPrompt(message: String, predictLength: Int = DEFAULT_PREDICT_LENGTH): Flow<String>\n',
    '    fun sendUserPrompt(message: String, predictLength: Int = DEFAULT_PREDICT_LENGTH): Flow<String>\n\n'
    '    /** Sends a still image with its instruction to the local vision model. */\n'
    '    fun sendImagePrompt(message: String, image: ByteArray, predictLength: Int = DEFAULT_PREDICT_LENGTH): Flow<String>\n\n'
    '    /** Loads a separate mmproj GGUF for the currently loaded text model. */\n'
    '    suspend fun loadVisionProjector(pathToProjector: String)\n')

replace_once(impl,
    '    @FastNative\n    private external fun processUserPrompt(userPrompt: String, predictLength: Int): Int\n',
    '    @FastNative\n    private external fun processUserPrompt(userPrompt: String, predictLength: Int): Int\n\n'
    '    private external fun loadVisionProjectorNative(projectorPath: String): Int\n\n'
    '    private external fun processUserPromptWithImage(userPrompt: String, imageBytes: ByteArray, predictLength: Int): Int\n')

replace_once(impl,
    '    /**\n     * Benchmark the model\n     */\n    override suspend fun bench',
    '''    /** Load mmproj without replacing the working text model if loading fails. */
    override suspend fun loadVisionProjector(pathToProjector: String) =
        withContext(llamaDispatcher) {
            require(pathToProjector.isNotBlank()) { "Projector path is empty" }
            require(File(pathToProjector).let { it.exists() && it.isFile }) {
                "Projector file does not exist"
            }
            check(_state.value is InferenceEngine.State.ModelReady) {
                "Vision projector can only be loaded while the text model is ready"
            }
            val result = loadVisionProjectorNative(pathToProjector)
            check(result == 0) { "Failed to load a compatible vision projector (code " + result + ")" }
        }

    /** Sends one still image through mtmd, then streams the generated response. */
    override fun sendImagePrompt(
        message: String,
        image: ByteArray,
        predictLength: Int,
    ): Flow<String> = flow {
        require(message.isNotBlank()) { "Image prompt cannot be empty" }
        require(image.isNotEmpty() && image.size <= 8 * 1024 * 1024) {
            "Image must be between 1 byte and 8 MiB"
        }
        require(predictLength in 1..2048) { "Prediction length is outside the supported range" }
        check(_state.value is InferenceEngine.State.ModelReady) {
            "Image prompt discarded due to: " + _state.value.javaClass.simpleName
        }
        try {
            Log.i(TAG, "Sending image prompt...")
            _readyForSystemPrompt = false
            _state.value = InferenceEngine.State.ProcessingUserPrompt
            val result = processUserPromptWithImage(message, image, predictLength)
            check(result == 0) { "Failed to process image prompt (code " + result + ")" }
            _state.value = InferenceEngine.State.Generating
            while (!_cancelGeneration) {
                generateNextToken()?.let { token ->
                    if (token.isNotEmpty()) emit(token)
                } ?: break
            }
            _state.value = InferenceEngine.State.ModelReady
        } catch (e: CancellationException) {
            _state.value = InferenceEngine.State.ModelReady
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Error during image generation!", e)
            _state.value = InferenceEngine.State.Error(e)
            throw e
        }
    }.flowOn(llamaDispatcher)

    /**
     * Benchmark the model
     */
    override suspend fun bench''')

replace_once(impl,
    '                is InferenceEngine.State.Error -> {\n'
    '                    Log.i(TAG, "Resetting error states...")\n'
    '                    _state.value = InferenceEngine.State.Initialized\n'
    '                    Log.i(TAG, "States reset!")\n'
    '                    Unit\n'
    '                }',
    '                is InferenceEngine.State.Error -> {\n'
    '                    Log.i(TAG, "Releasing native resources after an error...")\n'
    '                    unload()\n'
    '                    _state.value = InferenceEngine.State.Initialized\n'
    '                    Log.i(TAG, "Native resources released; state reset.")\n'
    '                    Unit\n'
    '                }')

replace_once(native, '#include "llama.h"\n',
    '#include "llama.h"\n#include "mtmd.h"\n#include "mtmd-helper.h"\n')
replace_once(native, 'static common_sampler                   * g_sampler;\n',
    'static common_sampler                   * g_sampler;\nstatic mtmd_context                     * g_mtmd_ctx = nullptr;\n')

replace_once(native,
    '    g_model = model;\n    return 0;\n}\n\nstatic llama_context *init_context',
    '    g_model = model;\n    return 0;\n}\n\n'
    'extern "C"\nJNIEXPORT jint JNICALL\n'
    'Java_com_arm_aichat_internal_InferenceEngineImpl_loadVisionProjectorNative(\n'
    '        JNIEnv *env, jobject, jstring jprojector_path) {\n'
    '    if (!g_model || !jprojector_path) return 1;\n'
    '    const char *projector_path = env->GetStringUTFChars(jprojector_path, nullptr);\n'
    '    if (!projector_path) return 1;\n'
    '    auto params = mtmd_context_params_default();\n'
    '    params.use_gpu = false;\n'
    '    mtmd_context *candidate = mtmd_init_from_file(projector_path, g_model, params);\n'
    '    env->ReleaseStringUTFChars(jprojector_path, projector_path);\n'
    '    if (!candidate || !mtmd_support_vision(candidate)) {\n'
    '        if (candidate) mtmd_free(candidate);\n'
    '        LOGe("%s: mmproj load failed; text model remains available", __func__);\n'
    '        return 2;\n'
    '    }\n'
    '    if (g_mtmd_ctx) mtmd_free(g_mtmd_ctx);\n'
    '    g_mtmd_ctx = candidate;\n'
    '    LOGi("%s: vision projector loaded", __func__);\n'
    '    return 0;\n'
    '}\n\n'
    'static llama_context *init_context')

replace_once(native,
    '    if (clear_kv_cache)\n        llama_memory_clear(llama_get_memory(g_context), false);',
    '    if (clear_kv_cache && g_context)\n'
    '        llama_memory_clear(llama_get_memory(g_context), false);')

replace_once(native, 'static bool is_valid_utf8(const char *string) {\n',
'''extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_processUserPromptWithImage(
        JNIEnv *env, jobject, jstring juser_prompt, jbyteArray jimage_bytes, jint n_predict) {
    if (!g_model || !g_context || !g_mtmd_ctx || !juser_prompt || !jimage_bytes) return 1;
    if (n_predict < 1 || n_predict > 2048) return 1;
    const jsize image_size = env->GetArrayLength(jimage_bytes);
    if (image_size <= 0 || image_size > 8 * 1024 * 1024) return 1;

    const char *user_prompt = env->GetStringUTFChars(juser_prompt, nullptr);
    if (!user_prompt) return 1;
    jbyte *image_bytes = env->GetByteArrayElements(jimage_bytes, nullptr);
    if (!image_bytes) {
        env->ReleaseStringUTFChars(juser_prompt, user_prompt);
        return 1;
    }

    const char *marker = mtmd_get_marker(g_mtmd_ctx);
    if (!marker || !*marker) {
        env->ReleaseByteArrayElements(jimage_bytes, image_bytes, JNI_ABORT);
        env->ReleaseStringUTFChars(juser_prompt, user_prompt);
        return 2;
    }
    auto bitmap_wrapper = mtmd_helper_bitmap_init_from_buf(
        g_mtmd_ctx, reinterpret_cast<const unsigned char *>(image_bytes),
        static_cast<size_t>(image_size), false, mtmd_helper_init_opt_default());
    env->ReleaseByteArrayElements(jimage_bytes, image_bytes, JNI_ABORT);
    if (!bitmap_wrapper.bitmap) {
        env->ReleaseStringUTFChars(juser_prompt, user_prompt);
        LOGe("%s: supplied image could not be decoded", __func__);
        return 3;
    }

    reset_short_term_states();
    const bool has_chat_template = common_chat_templates_was_explicit(g_chat_templates.get());
    common_chat_msg new_msg;
    new_msg.role = ROLE_USER;
    new_msg.content = std::string(user_prompt) + "\\n" + marker;
    std::string formatted_prompt = new_msg.content;
    if (has_chat_template) {
        formatted_prompt = common_chat_format_single(
            g_chat_templates.get(), chat_msgs, new_msg, true, /* use_jinja */ false);
    }
    env->ReleaseStringUTFChars(juser_prompt, user_prompt);

    mtmd_input_text input_text = {
        formatted_prompt.c_str(), formatted_prompt.size(),
        has_chat_template, has_chat_template
    };
    const mtmd_bitmap *bitmaps[] = { bitmap_wrapper.bitmap };
    mtmd_input_chunks *chunks = mtmd_input_chunks_init();
    if (!chunks) {
        mtmd_bitmap_free(bitmap_wrapper.bitmap);
        if (bitmap_wrapper.video_ctx) mtmd_helper_video_free(bitmap_wrapper.video_ctx);
        return 4;
    }
    const int tokenize_result = mtmd_tokenize(g_mtmd_ctx, chunks, &input_text, bitmaps, 1);
    if (tokenize_result != 0) {
        mtmd_input_chunks_free(chunks);
        mtmd_bitmap_free(bitmap_wrapper.bitmap);
        if (bitmap_wrapper.video_ctx) mtmd_helper_video_free(bitmap_wrapper.video_ctx);
        LOGe("%s: mtmd_tokenize failed with %d", __func__, tokenize_result);
        return 5;
    }

    llama_pos new_position = current_position;
    const int eval_result = mtmd_helper_eval_chunks(
        g_mtmd_ctx, g_context, chunks, current_position, 0, BATCH_SIZE, true, &new_position);
    mtmd_input_chunks_free(chunks);
    mtmd_bitmap_free(bitmap_wrapper.bitmap);
    if (bitmap_wrapper.video_ctx) mtmd_helper_video_free(bitmap_wrapper.video_ctx);
    if (eval_result != 0) {
        LOGe("%s: multimodal evaluation failed with %d", __func__, eval_result);
        return 6;
    }

    chat_msgs.push_back(new_msg);
    current_position = new_position;
    stop_generation_position = current_position + n_predict;
    LOGi("%s: image prompt evaluated at position %d", __func__, current_position);
    return 0;
}

static bool is_valid_utf8(const char *string) {
''')

replace_once(native,
    '    // Free up resources\n    common_sampler_free(g_sampler);',
    '    // Release resources in dependency order; unload is also safe after partial initialization.\n'
    '    if (g_mtmd_ctx) { mtmd_free(g_mtmd_ctx); g_mtmd_ctx = nullptr; }\n'
    '    if (g_sampler) { common_sampler_free(g_sampler); g_sampler = nullptr; }\n'
    '    g_chat_templates.reset();\n'
    '    g_batch = common_batch();\n'
    '    if (g_context) { llama_free(g_context); g_context = nullptr; }\n'
    '    if (g_model) { llama_model_free(g_model); g_model = nullptr; }')

g = gradle.read_text(encoding="utf-8")
c = cmake.read_text(encoding="utf-8")
api_text = api.read_text(encoding="utf-8")
impl_text = impl.read_text(encoding="utf-8")
native_text = native.read_text(encoding="utf-8")
if not all((
    '-DLLAMA_BUILD_MTMD=ON' in g,
    'tools/mtmd)' in c,
    '        mtmd\n' in c,
    'fun sendImagePrompt(message: String, image: ByteArray' in api_text,
    'suspend fun loadVisionProjector(pathToProjector: String)' in api_text,
    'processUserPromptWithImage' in impl_text,
    'loadVisionProjectorNative' in impl_text,
    'mtmd_helper_eval_chunks' in native_text,
    'g_mtmd_ctx = nullptr' in native_text,
    'if (clear_kv_cache && g_context)' in native_text,
    'if (g_model) { llama_model_free(g_model); g_model = nullptr; }' in native_text,
    'Releasing native resources after an error...' in impl_text,
)):
    raise SystemExit("Android mtmd + JNI multimodal source integration verification failed")
print("Applied and verified Android mtmd, mmproj lifecycle, and image-input JNI edits.")
if not all((
    '-DLLAMA_BUILD_MTMD=ON' in g,
    '        ${LLAMA_SRC}/ggml/src\n        ${LLAMA_SRC}/tools/mtmd)' in c,
    '        llama\n        mtmd\n' in c,
)):
    raise SystemExit("mtmd integration verification failed")
print("Applied and verified Android mtmd source edits.")
PY

echo "Android mtmd integration is ready on pinned llama.cpp revision $EXPECTED_REV."
