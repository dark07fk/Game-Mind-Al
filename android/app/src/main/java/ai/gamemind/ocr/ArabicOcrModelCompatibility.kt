package ai.gamemind.ocr

import ai.onnxruntime.OnnxJavaType
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import ai.onnxruntime.TensorInfo

/**
 * Performs a metadata-only compatibility gate against the tensor contract used
 * by the pinned PaddleOCR Android SDK. No inference is run and no backend is
 * registered by this probe.
 */
object ArabicOcrModelCompatibility {
    data class Report(
        val detectorInput: List<Long>,
        val detectorOutput: List<Long>,
        val recognizerInput: List<Long>,
        val recognizerOutput: List<Long>,
        val recognizerOutputName: String
    )

    fun inspect(models: ArabicOcrModelInstaller.InstalledModels): Report {
        require(models.detector.isFile && models.recognizer.isFile) {
            "ملفات نماذج OCR العربي غير مكتملة"
        }

        val environment = OrtEnvironment.getEnvironment()
        val options = OrtSession.SessionOptions()
        options.setIntraOpNumThreads(1)
        var detectorSession: OrtSession? = null
        var recognizerSession: OrtSession? = null
        try {
            detectorSession = environment.createSession(models.detector.absolutePath, options)
            recognizerSession = environment.createSession(models.recognizer.absolutePath, options)

            val detInput = tensorShape(detectorSession.inputInfo.values.firstOrNull()?.info, "مدخل الكاشف")
            val detOutputEntry = detectorSession.outputInfo.entries.firstOrNull()
                ?: error("نموذج كشف النص لا يحتوي على مخرج")
            val detOutput = tensorShape(detOutputEntry.value.info, "مخرج الكاشف")

            val recInput = tensorShape(recognizerSession.inputInfo.values.firstOrNull()?.info, "مدخل التعرّف")
            val recOutputEntry = recognizerSession.outputInfo.entries.firstOrNull()
                ?: error("نموذج التعرّف لا يحتوي على مخرج")
            val recOutput = tensorShape(recOutputEntry.value.info, "مخرج التعرّف")

            require(detInput.size == 4) {
                "مدخل كاشف النص لا يطابق شكل NCHW رباعي الأبعاد"
            }
            require(detOutput.size == 4) {
                "مخرج كاشف النص لا يطابق خريطة DB رباعية الأبعاد"
            }
            require(recInput.size == 4) {
                "مدخل التعرّف لا يطابق شكل NCHW رباعي الأبعاد"
            }
            require(recOutput.size == 3) {
                "أول مخرج للتعرّف ليس CTC ثلاثي الأبعاد؛ لا يمكن استخدام محلّل SDK الحالي بأمان"
            }
            require(recOutput[2] == -1L || recOutput[2] > 1L) {
                "عدد فئات مخرج CTC غير صالح"
            }

            return Report(
                detectorInput = detInput,
                detectorOutput = detOutput,
                recognizerInput = recInput,
                recognizerOutput = recOutput,
                recognizerOutputName = recOutputEntry.key
            )
        } finally {
            try {
                detectorSession?.close()
            } finally {
                try {
                    recognizerSession?.close()
                } finally {
                    options.close()
                }
            }
        }
    }

    private fun tensorShape(info: Any?, label: String): List<Long> {
        val tensorInfo = info as? TensorInfo
            ?: error("$label ليس موتر ONNX")
        require(tensorInfo.type == OnnxJavaType.FLOAT) {
            "$label يجب أن يكون من النوع FLOAT"
        }
        val shape = tensorInfo.shape.toList()
        require(shape.isNotEmpty() && shape.none { it == 0L || it < -1L }) {
            "$label يحتوي أبعاداً غير صالحة"
        }
        return shape
    }
}
