package ai.gamemind.voice

import android.content.Context
import com.github.csukuangfj.piper.phonemize.piperPhonemizeInitialize
import com.github.csukuangfj.piper.phonemize.piperPhonemizeText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/**
 * Local Arabic text-to-phoneme frontend for the Nabra/Kokoro voice stack.
 *
 * Initialization and phonemization are lazy and happen only when a caller
 * explicitly requests speech processing. No microphone or network access.
 */
object ArabicPiperPhonemizer {
    private val initializationMutex = Mutex()

    @Volatile
    private var initialized = false

    suspend fun phonemize(context: Context, text: String): List<IntArray> =
        withContext(Dispatchers.IO) {
            require(text.isNotBlank()) { "نص النطق فارغ" }
            require(text.length <= MAX_INPUT_CHARACTERS) {
                "النص طويل جداً لطلب نطق واحد؛ قسّمه إلى مقاطع أقصر"
            }

            ensureInitialized(context.applicationContext)

            val result = piperPhonemizeText(text, ARABIC_LANGUAGE)
                ?: error("تعذر تحويل النص العربي إلى وحدات صوتية")

            try {
                val sentenceCount = result.numSentences
                require(sentenceCount in 1..MAX_SENTENCES) {
                    "عدد جمل النطق خارج الحدود المدعومة"
                }

                buildList(sentenceCount) {
                    for (index in 0 until sentenceCount) {
                        val phonemes = result.getPhonemes(index)
                        require(phonemes.isNotEmpty()) {
                            "أنتج محرك التحويل جملة صوتية فارغة"
                        }
                        // Nabra's Kokoro style table has a finite token window.
                        // Keep a conservative preflight limit; runtime tokenization
                        // still requires validation against the exact model package.
                        require(phonemes.size <= MAX_PHONEME_CODEPOINTS_PER_SENTENCE) {
                            "مقطع النطق أطول من الحد الآمن المبدئي"
                        }
                        add(phonemes.copyOf())
                    }
                }
            } finally {
                result.close()
            }
        }

    private suspend fun ensureInitialized(context: Context) {
        initializationMutex.withLock {
            if (initialized) return
            val status = piperPhonemizeInitialize(context)
            check(status >= 0) { "تعذر تهيئة محرك التحويل الصوتي المحلي" }
            initialized = true
        }
    }

    private const val ARABIC_LANGUAGE = "ar"
    private const val MAX_INPUT_CHARACTERS = 4000
    private const val MAX_SENTENCES = 16
    private const val MAX_PHONEME_CODEPOINTS_PER_SENTENCE = 480
}
