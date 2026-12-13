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
    // Layer 2: Expanded Promo, Marketing & Non-Transaction Filter (Run First)
    private val PROMO_AND_IGNORE_PHRASES = listOf(
        "otp",
        "one time password",
        "verification code",
        "hype hour",
        "is live",
        "flat ₹",
        "flat rs",
        "flat inr",
        "get flat",
        "claim cashback",
        "earn cashback",
        "get cashback",
        "win cashback",
        "cashback up to",
        "win up to",
        "upto",
        "up to",
        "limited time",
        "hurry",
        "expires",
        "offer ends",
        "scratch card",
        "assured",
        "guaranteed",
        "chance to win",
        "jackpot",
        "refer & earn",
        "refer and earn",
        "invite friends",
        "exclusive",
        "special offer",
        "offer",
        "festive",
        "coupon",
        "discount",
        "voucher",
        "promo",
        "bonus",
        "pay electricity",
        "pay your",
        "pay bill",
        "pay now",
        "recharge now",
        "bill of ₹",
        "bill of rs",
        "bill of inr",
        "min spend",
        "minimum order",
        "minimum transaction",
        "starting at",
        "worth ₹",
        "worth rs",
        "worth inr",
        "only ₹",
        "only rs",
        "only inr",
        "for just",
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

    // Layer 3: Strict Past-Tense Completed Transaction Verbs (Word Boundaries)
    // Incoming / Credit regex patterns (Checked FIRST!)
    private val INCOMING_REGEXES = listOf(
        Pattern.compile("\\b(credited|received|deposited|refunded)\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\bpaid\\s+you\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\bsent\\s+you\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\badded\\s+to\\s+your\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\bmoney\\s+received\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\brefund\\s+of\\b", Pattern.CASE_INSENSITIVE)
    )

    // Outgoing / Expense regex patterns
    private val EXPENSE_VERB_REGEX = Pattern.compile(
        "\\b(debited|paid|sent|spent|deducted|transferred|withdrawn|charged|purchased)\\b",
        Pattern.CASE_INSENSITIVE
    )

    private val EXPENSE_YOU_PAID_REGEX = Pattern.compile(
        "\\byou\\s+paid\\b",
        Pattern.CASE_INSENSITIVE
    )

    private val EXPENSE_PAYMENT_OF_REGEX = Pattern.compile(
        "\\bpayment\\s+of\\s+(?:rs\\.?|inr|₹)\\s*[0-9,.]+\\s+(?:is\\s+|was\\s+)?(?:successful|completed|done|made|to|at)\\b",
        Pattern.CASE_INSENSITIVE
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
        "fedral" to "Fedral",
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

        // Step 1: Layer 2 Expanded Promo & Offer Filter
        for (phrase in PROMO_AND_IGNORE_PHRASES) {
            if (lower.contains(phrase)) {
                return null
            }
        }

        // Smart cashback rule: Reject unless explicitly completed credit without promo words
        if (lower.contains("cashback")) {
            val hasCompletedCredit = lower.contains("credited") || lower.contains("received") || lower.contains("deposited")
            if (!hasCompletedCredit) {
                return null
            }
        }

        // Step 2: Amount Extraction with Threshold / Offer Filter (e.g. ₹100+, 20% off)
        var parsedAmount = 0.0
        for (pattern in AMOUNT_REGEXES) {
            val matcher = pattern.matcher(combined)
            while (matcher.find()) {
                val rawAmountStr = matcher.group(1) ?: continue
                val matchEnd = matcher.end()
                val trailing = if (matchEnd < combined.length) combined.substring(matchEnd).trimStart() else ""

                // Reject threshold / offer amounts: e.g. ₹100+, ₹50 off, 20%
                if (trailing.startsWith("+") || trailing.startsWith("%") || trailing.startsWith("off", ignoreCase = true)) {
                    continue
                }

                val cleanStr = rawAmountStr.replace(",", "").trim()
                val parsed = cleanStr.toDoubleOrNull()
                if (parsed != null && parsed > 0.0) {
                    parsedAmount = parsed
                    break
                }
            }
            if (parsedAmount > 0.0) break
        }
        if (parsedAmount <= 0.0) {
            return null
        }

        // Step 3: Layer 3 Strict Past-Tense Completed Transaction Verb Matching
        // Guard against "postpaid" / "prepaid" matching "paid"
        val verbCheckText = lower
            .replace("postpaid", "")
            .replace("post-paid", "")
            .replace("post paid", "")
            .replace("prepaid", "")
            .replace("pre-paid", "")
            .replace("pre paid", "")

        var type: String? = null

        // Check incoming patterns FIRST
        for (pattern in INCOMING_REGEXES) {
            if (pattern.matcher(lower).find()) {
                type = "income"
                break
            }
        }

        // Check expense patterns ONLY IF income didn't match
        if (type == null) {
            if (EXPENSE_VERB_REGEX.matcher(verbCheckText).find() ||
                EXPENSE_YOU_PAID_REGEX.matcher(verbCheckText).find() ||
                EXPENSE_PAYMENT_OF_REGEX.matcher(lower).find()) {
                type = "expense"
            }
        }

        // Imperative "pay", "payment" alone, or "bill" without completed past-tense verbs are rejected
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
            if (lower.contains("atm") || lower.contains("cash withdrawal") || lower.contains("cash wdl")) {
                merchant = "ATM Cash Withdrawal"
            } else if (Pattern.compile("\\bself\\b", Pattern.CASE_INSENSITIVE).matcher(lower).find()) {
                merchant = "Self Transfer"
            } else {
                merchant = if (type == "income") "Received Payment" else if (bankHint.isNotEmpty()) "$bankHint Payment" else "Payment"
            }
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

            // Pattern 2: "paid to X", "sent to X", "transferred to X", "to X" (skip currency tokens like "by Rs.500")
            val toPattern = Pattern.compile("(?:paid\\s+to|sent\\s+to|transferred\\s+to|at|to|from|by)\\s+(?!(?:rs\\.?|inr|₹))([A-Za-z0-9\\s.&'-]+)", Pattern.CASE_INSENSITIVE)
            val m2 = toPattern.matcher(text)
            while (m2.find()) {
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
        val generic = listOf("your a/c", "your account", "bank", "account", "vpa", "upi", "user", "payment", "a/c", "card", "rs", "inr")
        return !generic.contains(lower)
    }
}
