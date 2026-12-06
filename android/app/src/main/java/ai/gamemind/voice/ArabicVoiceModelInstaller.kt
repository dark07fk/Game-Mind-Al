package ai.gamemind.voice

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.BufferedInputStream
import java.io.FileInputStream
import java.io.FileOutputStream
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.UUID
import ai.gamemind.update.VerifiedUpdateDownloader

/**
 * Installs pinned Arabic voice-model assets into app-private storage.
 *
 * This class performs no work until a caller explicitly invokes install().
 * It never records audio, loads a model, grants permissions, or sends user data.
 * The caller remains responsible for presenting a clear user-initiated install action.
 */
object ArabicVoiceModelInstaller {
    enum class Package {
        MOONSHINE_AR_ASR,
        NABRA_MSA_TTS
    }

    data class InstalledPackage(
        val id: String,
        val directory: File,
        val files: Map<String, File>,
        val revision: String
    )

    private data class Artifact(
        val id: String,
        val fileName: String,
        val url: String,
        val sha256: String
    )

    private data class ModelPackage(
        val id: String,
        val revision: String,
        val language: String,
        val license: String,
        val artifacts: List<Artifact>
    )

    private val installMutex = Mutex()

    private const val MOONSHINE_REVISION = "00c1062f1b70e4da96658486f4fd79552d8bc22b"
    private const val NABRA_REVISION = "7fe12ea85baeb7a38c58d7c5370c87c95b16adb9"
    private const val MOONSHINE_REPOSITORY =
        "https://huggingface.co/csukuangfj2/sherpa-onnx-moonshine-base-ar-quantized-2026-02-27/resolve/$MOONSHINE_REVISION"
    private const val NABRA_REPOSITORY =
        "https://huggingface.co/marwanelamami/nabra-82m-sherpa-onnx/resolve/$NABRA_REVISION"

    private val moonshine = ModelPackage(
        id = "moonshine-ar-v2",
        revision = MOONSHINE_REVISION,
        language = "Arabic (Modern Standard Arabic evaluation only)",
        license = "Moonshine Community License; non-English model terms apply",
        artifacts = listOf(
            Artifact(
                id = "voice-moonshine-encoder",
                fileName = "encoder_model.ort",
                url = "$MOONSHINE_REPOSITORY/encoder_model.ort",
                sha256 = "68e50ebe0317ce909f098044a5dda2a76e6b86dc882829a317771fbafc5826ae"
            ),
            Artifact(
                id = "voice-moonshine-decoder",
                fileName = "decoder_model_merged.ort",
                url = "$MOONSHINE_REPOSITORY/decoder_model_merged.ort",
                sha256 = "8f272cb50818e28ad86bbffc21e1450a4d57155e95f099ca6a236f38f4d9eafb"
            ),
            Artifact(
                id = "voice-moonshine-tokens",
                fileName = "tokens.txt",
                url = "$MOONSHINE_REPOSITORY/tokens.txt",
                sha256 = "2870d843e14c1e187bf1913a521562a63b53933814bd7f2145120468f494a049"
            ),
            Artifact(
                id = "voice-moonshine-license",
                fileName = "LICENSE",
                url = "$MOONSHINE_REPOSITORY/LICENSE",
                sha256 = "6148d7574a6554b7379b633cfd4c4fe5840c3f548d13bc83e00b52dc6fa00abd"
            )
        )
    )

    private val nabra = ModelPackage(
        id = "nabra-82m-msa-int8",
        revision = NABRA_REVISION,
        language = "Arabic Modern Standard Arabic; af_msa; 24 kHz mono",
        license = "Apache-2.0",
        artifacts = listOf(
            Artifact(
                id = "voice-nabra-model",
                fileName = "model.int8.onnx",
                url = "$NABRA_REPOSITORY/model.int8.onnx",
                sha256 = "c7d97415185e473be829a35d8db1c33f5a93a8dca2469c27d1a79afc97379aad"
            ),
            Artifact(
                id = "voice-nabra-voices",
                fileName = "voices.bin",
                url = "$NABRA_REPOSITORY/voices.bin",
                sha256 = "129d447a7c9bdce1d5b6cb5ecb789bbfd9f427b7775131a97dfa5638583b3b92"
            ),
            Artifact(
                id = "voice-nabra-tokens",
                fileName = "tokens.txt",
                url = "$NABRA_REPOSITORY/tokens.txt",
                sha256 = "edfe98c9dd03d52ed8bd8d3cd906e32983cccd4e53b3ebc38f0bd4911276549d"
            ),
            Artifact(
                id = "voice-nabra-model-card",
                fileName = "README.md",
                url = "$NABRA_REPOSITORY/README.md",
                sha256 = "57b313bb7c6865f24c7f2924210aeab5e51235a62f903a242ea524c22c789895"
            ),
            Artifact(
                id = "voice-nabra-apache-license",
                fileName = "LICENSE-2.0.txt",
                url = "https://www.apache.org/licenses/LICENSE-2.0.txt",
                sha256 = "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"
            ),
            Artifact(
                id = "voice-nabra-espeak-data",
                fileName = "espeak-ng-data.tar.bz2",
                url = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/espeak-ng-data.tar.bz2",
                sha256 = "4135ccf82e1f40613491c0874d4945ae9e9c7840933d8e25a6f9e003d9ebf533"
            )
        )
    )

    /**
     * Downloads and verifies a selected package only when explicitly called.
     * Existing installed files remain intact unless every artifact verifies successfully.
     */
    suspend fun install(context: Context, selected: Package): InstalledPackage =
        installMutex.withLock {
            withContext(Dispatchers.IO) {
                val spec = when (selected) {
                    Package.MOONSHINE_AR_ASR -> moonshine
                    Package.NABRA_MSA_TTS -> nabra
                }
                val appContext = context.applicationContext
                val modelRoot = File(appContext.filesDir, "voice-models")
                check(modelRoot.mkdirs() || modelRoot.isDirectory) {
                    "تعذر إنشاء مساحة نماذج الصوت"
                }

                val root = modelRoot.canonicalFile
                val destination = File(root, spec.id).canonicalFile
                check(destination.parentFile == root) { "مسار تثبيت الصوت غير آمن" }

                val staging = File(root, ".${spec.id}.${UUID.randomUUID()}.staging")
                val backup = File(root, ".${spec.id}.${UUID.randomUUID()}.backup")
                check(staging.mkdirs()) { "تعذر إنشاء مجلد التثبيت المؤقت" }

                val downloader = VerifiedUpdateDownloader(
                    context = appContext,
                    allowedHosts = setOf(
                        "huggingface.co",
                        "cdn-lfs.huggingface.co",
                        "cas-bridge.xethub.hf.co",
                        "us.aws.cdn.hf.co",
                        "www.apache.org",
                        "github.com",
                        "release-assets.githubusercontent.com",
                        "objects.githubusercontent.com"
                    ),
                    maxBytes = MAX_ARTIFACT_BYTES,
                    reserveBytes = MIN_FREE_BYTES
                )

                var previousMoved = false
                try {
                    val installedFiles = linkedMapOf<String, File>()
                    for (artifact in spec.artifacts) {
                        currentCoroutineContext().ensureActive()
                        val verified = downloader.download(
                            id = artifact.id,
                            source = artifact.url,
                            expectedSha256 = artifact.sha256
                        )
                        val stagedFile = File(staging, artifact.fileName)
                        try {
                            copyAndVerify(verified.file, stagedFile, artifact.sha256)
                        } finally {
                            // Avoid retaining a second 200+ MB copy in update-lab after staging.
                            verified.file.delete()
                        }
                        installedFiles[artifact.fileName] = stagedFile
                    }

                    if (selected == Package.NABRA_MSA_TTS) {
                        val archive = installedFiles["espeak-ng-data.tar.bz2"]
                            ?: error("ملف بيانات النطق العربي غير موجود")
                        val dataDirectory = File(staging, "espeak-ng-data")
                        extractEspeakData(archive, dataDirectory)
                        installedFiles["espeak-ng-data"] = dataDirectory
                    }

                    val metadata = JSONObject()
                        .put("id", spec.id)
                        .put("revision", spec.revision)
                        .put("language", spec.language)
                        .put("license", spec.license)
                        .put("installedAt", System.currentTimeMillis())
                        .put("verified", true)
                        .put("files", spec.artifacts.map { artifact ->
                            JSONObject()
                                .put("name", artifact.fileName)
                                .put("sha256", artifact.sha256)
                        })
                    writeSynced(File(staging, "model-manifest.json"), metadata.toString())

                    currentCoroutineContext().ensureActive()
                    if (destination.exists()) {
                        Files.move(
                            destination.toPath(),
                            backup.toPath(),
                            StandardCopyOption.ATOMIC_MOVE
                        )
                        previousMoved = true
                    }

                    try {
                        Files.move(
                            staging.toPath(),
                            destination.toPath(),
                            StandardCopyOption.ATOMIC_MOVE
                        )
                    } catch (error: Exception) {
                        if (previousMoved && backup.exists() && !destination.exists()) {
                            Files.move(
                                backup.toPath(),
                                destination.toPath(),
                                StandardCopyOption.ATOMIC_MOVE
                            )
                            previousMoved = false
                        }
                        throw error
                    }

                    if (previousMoved) backup.deleteRecursively()
                    val finalFiles = installedFiles.mapValues { (_, stagedFile) ->
                        File(destination, stagedFile.relativeTo(staging).path)
                    }
                    InstalledPackage(spec.id, destination, finalFiles, spec.revision)
                } catch (error: Throwable) {
                    staging.deleteRecursively()
                    if (previousMoved && backup.exists() && !destination.exists()) {
                        runCatching {
                            Files.move(
                                backup.toPath(),
                                destination.toPath(),
                                StandardCopyOption.ATOMIC_MOVE
                            )
                        }
                    }
                    throw error
                } finally {
                    staging.deleteRecursively()
                    if (destination.exists()) backup.deleteRecursively()
                }
            }
        }

    /**
     * Extracts only regular files/directories under the expected archive root.
     * Rejects links, traversal paths, duplicate entries, and oversized expansion.
     */
    private fun extractEspeakData(archive: File, destination: File) {
        check(destination.mkdirs()) { "تعذر إنشاء مجلد بيانات النطق" }
        val root = destination.canonicalFile
        var entries = 0
        var expandedBytes = 0L
        val seen = HashSet<String>()

        BufferedInputStream(FileInputStream(archive)).use { buffered ->
            BZip2CompressorInputStream(buffered).use { bzip ->
                TarArchiveInputStream(bzip).use { tar ->
                    while (true) {
                        val entry = tar.nextTarEntry ?: break
                        entries++
                        check(entries <= MAX_ESPEAK_ENTRIES) { "أرشيف بيانات النطق يحتوي عناصر كثيرة جداً" }
                        val name = entry.name
                        check(!name.startsWith("/") && !name.contains('\\')) {
                            "مسار غير آمن داخل أرشيف بيانات النطق"
                        }
                        if (name == "espeak-ng-data" || name == "espeak-ng-data/") {
                            check(entry.isDirectory) { "نوع عنصر جذر بيانات النطق غير صالح" }
                            continue
                        }
                        check(name.startsWith("espeak-ng-data/")) {
                            "الأرشيف يحتوي ملفات خارج مجلد بيانات النطق"
                        }
                        val relative = name.removePrefix("espeak-ng-data/").trimEnd('/')
                        check(relative.isNotBlank() && relative.split('/').none { it.isBlank() || it == "." || it == ".." }) {
                            "مسار عنصر غير صالح داخل أرشيف بيانات النطق"
                        }
                        check(seen.add(relative)) { "الأرشيف يحتوي عنصراً مكرراً" }
                        check(!entry.isSymbolicLink && !entry.isLink && (entry.isDirectory || entry.isFile)) {
                            "نوع ملف غير مسموح داخل أرشيف بيانات النطق"
                        }

                        val outputFile = File(root, relative).canonicalFile
                        check(outputFile.toPath().startsWith(root.toPath())) {
                            "محاولة خروج من مجلد بيانات النطق"
                        }
                        if (entry.isDirectory) {
                            check(outputFile.mkdirs() || outputFile.isDirectory) {
                                "تعذر إنشاء مجلد فرعي لبيانات النطق"
                            }
                            continue
                        }

                        check(entry.size in 0..MAX_ESPEAK_EXPANDED_BYTES) {
                            "حجم عنصر بيانات النطق غير صالح"
                        }
                        expandedBytes += entry.size
                        check(expandedBytes <= MAX_ESPEAK_EXPANDED_BYTES) {
                            "حجم بيانات النطق بعد فك الضغط تجاوز الحد المسموح"
                        }
                        check(tar.canReadEntryData(entry)) { "تعذر قراءة عنصر من بيانات النطق" }
                        check(outputFile.parentFile?.mkdirs() != false) {
                            "تعذر إنشاء مسار بيانات النطق"
                        }
                        FileOutputStream(outputFile, false).use { output ->
                            val buffer = ByteArray(COPY_BUFFER_BYTES)
                            var written = 0L
                            while (true) {
                                val count = tar.read(buffer)
                                if (count < 0) break
                                written += count
                                check(written <= entry.size && written <= MAX_ESPEAK_EXPANDED_BYTES) {
                                    "عنصر بيانات النطق تجاوز حجمه المعلن"
                                }
                                output.write(buffer, 0, count)
                            }
                            check(written == entry.size) { "حجم عنصر بيانات النطق غير مكتمل" }
                            output.flush()
                            output.fd.sync()
                        }
                    }
                }
            }
        }

        check(File(root, "ar_dict").isFile && File(root, "phontab").isFile) {
            "بيانات النطق لا تحتوي ملفات اللغة العربية المطلوبة"
        }
        check(expandedBytes >= MIN_ESPEAK_EXPANDED_BYTES) {
            "بيانات النطق المستخرجة غير مكتملة"
        }
    }

    private suspend fun copyAndVerify(source: File, destination: File, expectedSha256: String) {
        val digest = MessageDigest.getInstance("SHA-256")
        var copied = 0L
        FileInputStream(source).use { input ->
            FileOutputStream(destination, false).use { output ->
                val buffer = ByteArray(COPY_BUFFER_BYTES)
                while (true) {
                    currentCoroutineContext().ensureActive()
                    val count = input.read(buffer)
                    if (count < 0) break
                    if (count == 0) continue
                    copied += count
                    check(copied <= MAX_ARTIFACT_BYTES) { "ملف نموذج الصوت تجاوز الحجم المحدد" }
                    digest.update(buffer, 0, count)
                    output.write(buffer, 0, count)
                }
                output.flush()
                output.fd.sync()
            }
        }
        val actual = digest.digest().joinToString("") { "%02x".format(it) }
        check(actual.equals(expectedSha256, ignoreCase = true)) {
            "فشل التحقق من الملف بعد نسخه إلى مجلد النماذج"
        }
    }

    private fun writeSynced(file: File, content: String) {
        FileOutputStream(file, false).use { output ->
            output.write(content.toByteArray(Charsets.UTF_8))
            output.flush()
            output.fd.sync()
        }
    }

    private const val MAX_ESPEAK_ENTRIES = 4096
    private const val MAX_ESPEAK_EXPANDED_BYTES = 64L * 1024L * 1024L
    private const val MIN_ESPEAK_EXPANDED_BYTES = 10L * 1024L * 1024L
    private const val MAX_ARTIFACT_BYTES = 128L * 1024L * 1024L
    private const val MIN_FREE_BYTES = 64L * 1024L * 1024L
    private const val COPY_BUFFER_BYTES = 64 * 1024
}
