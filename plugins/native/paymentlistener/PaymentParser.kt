package com.vaultpace.app.paymentlistener

import java.util.Locale
import java.util.regex.Pattern

data class ParsedPayment(
    val amount: Double,
    val type: String, // "income" or "expense"
    val merchant: String,
    val bankHint: String,
    val utr: String,
    val rawText: String
)

object PaymentParser {
    // 1. Strict Ignore / False-Positive Filter (Run First)
    private val IGNORE_KEYWORDS = listOf(
        "otp",
        "one time password",
        "verification code",
        "cashback up to",
        "win up to",
        "offer",
        "voucher",
        "pre-approved",
        "loan",
        "apply now",
        "bill generated",
        "minimum due",
        "due on",
        "collect request",
        "has requested",
        "requesting",
        "mandate",
        "autopay setup",
        "failed",
        "declined",
        "unsuccessful",
        "reversed",
        "could not be completed"
    )

    // Incoming / Credit keywords (Order matters: checked FIRST!)
    private val INCOMING_PATTERNS = listOf(
        "paid you",
        "sent you",
        "credited",
        "received",
        "deposited",
        "refund",
        "cashback credited",
        "added to your",
        "money received",
        "has sent"
    )

    // Outgoing / Debit keywords
    private val OUTGOING_PATTERNS = listOf(
        "debited",
        "paid to",
        "paid",
        "sent to",
        "sent",
        "spent",
        "deducted",
        "transferred",
        "withdrawn",
        "payment of",
        "purchase"
    )

    // Amount regexes: ₹250, Rs. 250, Rs 2,500.50, INR 1,00,000.00, etc.
    private val AMOUNT_REGEXES = listOf(
        Pattern.compile("(?:(?:rs\\.?|inr|₹)\\s*([0-9,]+(?:\\.[0-9]{1,2})?))", Pattern.CASE_INSENSITIVE),
        Pattern.compile("(?:([0-9,]+(?:\\.[0-9]{1,2})?)\\s*(?:rs\\.?|inr|₹))", Pattern.CASE_INSENSITIVE),
        Pattern.compile("(?:([0-9,]+(?:\\.[0-9]{1,2})?)\\s*(?:inr))", Pattern.CASE_INSENSITIVE)
    )

    // 12-digit UPI Ref / UTR
    private val UTR_REGEX = Pattern.compile("(?:(?:upi\\s*ref(?:erence)?\\s*(?:no\\.?|num)?|utr|rrn)\\s*[:#\\-]?\\s*([0-9]{12}))", Pattern.CASE_INSENSITIVE)
    private val STANDALONE_12DIGIT_REGEX = Pattern.compile("\\b([0-9]{12})\\b")

    // Bank / Wallet keywords
    private val BANK_KEYWORDS = mapOf(
        "state bank" to "SBI",
        "sbi" to "SBI",
        "hdfc" to "HDFC",
        "icici" to "ICICI",
        "axis" to "Axis",
        "kotak" to "Kotak",
        "slice" to "Slice",
        "federal" to "Federal",
        "canara" to "Canara",
        "pnb" to "PNB",
        "bob" to "BOB",
        "bank of baroda" to "BOB",
        "indusind" to "IndusInd",
        "yes bank" to "Yes Bank",
        "union bank" to "Union Bank",
        "idfc" to "IDFC",
        "jupiter" to "Jupiter",
        "fi money" to "Fi",
        "gpay" to "GPay",
        "google pay" to "GPay",
        "phonepe" to "PhonePe",
        "paytm" to "Paytm",
        "bhim" to "BHIM",
        "cred" to "CRED",
        "cash" to "Cash"
    )

    fun parse(title: String, text: String, bigText: String, packageName: String): ParsedPayment? {
        val combined = "$title $text $bigText".trim()
        if (combined.isEmpty()) return null
        val lower = combined.toLowerCase(Locale.ROOT)

        // Step 1: Strict Ignore / False-Positive Filter
        for (kw in IGNORE_KEYWORDS) {
            if (lower.contains(kw)) {
                return null
            }
        }

        // Step 2: Amount Extraction
        var parsedAmount = 0.0
        for (pattern in AMOUNT_REGEXES) {
            val matcher = pattern.matcher(combined)
            if (matcher.find()) {
                val rawAmountStr = matcher.group(1) ?: continue
                val cleanStr = rawAmountStr.replace(",", "").trim()
                val parsed = cleanStr.toDoubleOrNull()
                if (parsed != null && parsed > 0.0) {
                    parsedAmount = parsed
                    break
                }
            }
        }
        if (parsedAmount <= 0.0) {
            return null
        }

        // Step 3: Direction Detection (Check Incoming FIRST!)
        var type: String? = null
        for (kw in INCOMING_PATTERNS) {
            if (lower.contains(kw)) {
                type = "income"
                break
            }
        }
        if (type == null) {
            for (kw in OUTGOING_PATTERNS) {
                if (lower.contains(kw)) {
                    type = "expense"
                    break
                }
            }
        }
        if (type == null) {
            return null
        }

        // Step 4: Bank / Wallet Hint Extraction
        var bankHint = ""
        for ((kw, canonical) in BANK_KEYWORDS) {
            if (lower.contains(kw)) {
                bankHint = canonical
                break
            }
        }
        if (bankHint.isEmpty()) {
            if (packageName.contains("paisa") || packageName.contains("gpay")) bankHint = "GPay"
            else if (packageName.contains("phonepe")) bankHint = "PhonePe"
            else if (packageName.contains("paytm")) bankHint = "Paytm"
            else if (packageName.contains("bhim")) bankHint = "BHIM"
            else if (packageName.contains("cred")) bankHint = "CRED"
            else if (packageName.contains("slice")) bankHint = "Slice"
        }

        // Step 5: UTR / Ref Extraction
        var utr = ""
        val utrMatcher = UTR_REGEX.matcher(combined)
        if (utrMatcher.find()) {
            utr = utrMatcher.group(1) ?: ""
        } else if (lower.contains("ref") || lower.contains("utr")) {
            val standaloneMatcher = STANDALONE_12DIGIT_REGEX.matcher(combined)
            if (standaloneMatcher.find()) {
                utr = standaloneMatcher.group(1) ?: ""
            }
        }

        // Step 6: Merchant / Counterparty Extraction
        var merchant = extractMerchant(combined, lower, type)
        if (merchant.isBlank()) {
            merchant = if (type == "income") "Received Payment" else if (bankHint.isNotEmpty()) "$bankHint Payment" else "Payment"
        }

        return ParsedPayment(
            amount = parsedAmount,
            type = type,
            merchant = merchant,
            bankHint = bankHint,
            utr = utr,
            rawText = combined
        )
    }

    private fun extractMerchant(text: String, lower: String, type: String): String {
        try {
            // Pattern 1: "... paid you" or "... sent you"
            if (type == "income") {
                val paidYouPattern = Pattern.compile("([A-Za-z0-9\\s.&'-]+?)\\s+(?:has\\s+)?(?:paid|sent)\\s+you", Pattern.CASE_INSENSITIVE)
                val m1 = paidYouPattern.matcher(text)
                if (m1.find()) {
                    val candidate = cleanMerchant(m1.group(1))
                    if (isValidMerchant(candidate)) return candidate
                }
            }

            // Pattern 2: "paid to X", "sent to X", "transferred to X", "to X"
            val toPattern = Pattern.compile("(?:paid\\s+to|sent\\s+to|transferred\\s+to|at|to|from|by)\\s+([A-Za-z0-9\\s.&'-]+)", Pattern.CASE_INSENSITIVE)
            val m2 = toPattern.matcher(text)
            if (m2.find()) {
                val candidate = cleanMerchant(m2.group(1))
                if (isValidMerchant(candidate)) return candidate
            }
        } catch (_: Exception) {}
        return ""
    }

    private fun cleanMerchant(raw: String?): String {
        if (raw == null) return ""
        var cleaned = raw.trim()

        // Stop at common boundary words
        val stopWords = listOf(
            " on ", " via ", " using ", " ref ", " utr ", " vpa ", " upi ",
            " a/c ", " acc ", " acct ", " bal ", " avl ", " balance ", " date ",
            " through ", " with ", " for ", " rs", " inr", " ₹", ".", ",", ";"
        )
        for (stop in stopWords) {
            val idx = cleaned.indexOf(stop, ignoreCase = true)
            if (idx != -1) {
                cleaned = cleaned.substring(0, idx).trim()
            }
        }

        // Strip VPA noise (e.g., user@okhdfcbank, foo@upi)
        cleaned = cleaned.replace(Regex("@[a-zA-Z0-9]+"), "").trim()
        // Strip account masks like XX1234 or *1234
        cleaned = cleaned.replace(Regex("[Xx*]{2,}[0-9]*"), "").trim()

        if (cleaned.length > 40) {
            cleaned = cleaned.substring(0, 40).trim()
        }
        return cleaned
    }

    private fun isValidMerchant(candidate: String): Boolean {
        if (candidate.length < 2) return false
        val lower = candidate.toLowerCase(Locale.ROOT)
        val generic = listOf("your a/c", "your account", "bank", "account", "vpa", "upi", "user", "payment", "a/c", "card")
        return !generic.contains(lower)
    }
}
