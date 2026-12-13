package com.vaultpace.app.paymentlistener

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class QueueItem(
    val id: String,
    val amount: Double,
    val type: String, // "expense" or "income"
    var merchant: String,
    var bankHint: String,
    val sourcePackage: String,
    val rawTitle: String,
    val timestamp: Long,
    var status: String, // "PENDING", "AUTO_APPROVED", "DISMISSED"
    val utr: String
) {
    fun toJson(): JSONObject {
        return JSONObject().apply {
            put("id", id)
            put("amount", amount)
            put("type", type)
            put("merchant", merchant)
            put("bankHint", bankHint)
            put("sourcePackage", sourcePackage)
            put("rawTitle", rawTitle)
            put("timestamp", timestamp)
            put("status", status)
            put("utr", utr)
        }
    }

    companion object {
        fun fromJson(json: JSONObject): QueueItem {
            return QueueItem(
                id = json.optString("id", ""),
                amount = json.optDouble("amount", 0.0),
                type = json.optString("type", "expense"),
                merchant = json.optString("merchant", ""),
                bankHint = json.optString("bankHint", ""),
                sourcePackage = json.optString("sourcePackage", ""),
                rawTitle = json.optString("rawTitle", ""),
                timestamp = json.optLong("timestamp", System.currentTimeMillis()),
                status = json.optString("status", "PENDING"),
                utr = json.optString("utr", "")
            )
        }
    }
}

class PendingQueueStore(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    companion object {
        private const val PREFS_NAME = "vaultpace_payment_queue"
        private const val KEY_ITEMS = "pending_items_json"
        private const val DUPLICATE_WINDOW_MS = 60_000L // 60 seconds
        private const val LOOKBACK_WINDOW_MS = 90_000L // 90 seconds lookback
        private const val MAX_QUEUE_SIZE = 100
    }

    @Synchronized
    fun addItem(
        amount: Double,
        type: String,
        merchant: String,
        bankHint: String,
        sourcePackage: String,
        rawTitle: String,
        utr: String
    ): QueueItem? {
        val now = System.currentTimeMillis()
        val items = loadItemsInternal()

        // 60-Second Duplicate Blocker:
        // Match only SAME direction (type):
        // - e.g. GPay Expense + Bank SMS Expense sharing UTR/amount -> drop duplicate.
        // - Bank A Expense + Bank B Income sharing UTR/amount -> keep BOTH so JS pairs them into a Self-Transfer!
        for (existing in items) {
            val timeDiff = Math.abs(now - existing.timestamp)
            if (timeDiff <= LOOKBACK_WINDOW_MS && existing.type == type) {
                val utrMatch = utr.isNotBlank() && existing.utr.isNotBlank() && utr == existing.utr
                val amountMatch = Math.abs(existing.amount - amount) < 0.01 && timeDiff <= DUPLICATE_WINDOW_MS

                if (utrMatch || amountMatch) {
                    // Enrich existing if merchant or bankHint was generic/missing
                    var enriched = false
                    if (existing.merchant.isBlank() || existing.merchant == "Payment" || existing.merchant == "Received Payment") {
                        if (merchant.isNotBlank() && merchant != "Payment" && merchant != "Received Payment") {
                            existing.merchant = merchant
                            enriched = true
                        }
                    }
                    if (existing.bankHint.isBlank() && bankHint.isNotBlank()) {
                        existing.bankHint = bankHint
                        enriched = true
                    }
                    if (enriched) {
                        saveItemsInternal(items)
                    }
                    // Silent duplicate drop (do NOT create duplicate or re-fire notification)
                    return null
                }
            }
        }

        val newItem = QueueItem(
            id = "pay_${now}_${UUID.randomUUID().toString().substring(0, 6)}",
            amount = amount,
            type = type,
            merchant = merchant,
            bankHint = bankHint,
            sourcePackage = sourcePackage,
            rawTitle = rawTitle,
            timestamp = now,
            status = "PENDING",
            utr = utr
        )

        items.add(0, newItem)
        // Trim to MAX_QUEUE_SIZE
        if (items.size > MAX_QUEUE_SIZE) {
            items.subList(MAX_QUEUE_SIZE, items.size).clear()
        }
        saveItemsInternal(items)
        return newItem
    }

    @Synchronized
    fun getItems(): List<QueueItem> {
        return loadItemsInternal()
    }

    @Synchronized
    fun getActivePendingAndApprovedJson(): String {
        val items = loadItemsInternal().filter { it.status == "PENDING" || it.status == "AUTO_APPROVED" }
        val array = JSONArray()
        for (item in items) {
            array.put(item.toJson())
        }
        return array.toString()
    }

    @Synchronized
    fun updateStatus(id: String, status: String): Boolean {
        val items = loadItemsInternal()
        val target = items.find { it.id == id } ?: return false
        target.status = status
        saveItemsInternal(items)
        return true
    }

    @Synchronized
    fun removeItem(id: String): Boolean {
        val items = loadItemsInternal()
        val removed = items.removeAll { it.id == id }
        if (removed) {
            saveItemsInternal(items)
        }
        return removed
    }

    @Synchronized
    fun clearAll(): Boolean {
        prefs.edit().remove(KEY_ITEMS).apply()
        return true
    }

    private fun loadItemsInternal(): MutableList<QueueItem> {
        val raw = prefs.getString(KEY_ITEMS, "[]") ?: "[]"
        val list = mutableListOf<QueueItem>()
        try {
            val array = JSONArray(raw)
            for (i in 0 until array.length()) {
                val obj = array.optJSONObject(i) ?: continue
                list.add(QueueItem.fromJson(obj))
            }
        } catch (_: Exception) {}
        return list
    }

    private fun saveItemsInternal(items: List<QueueItem>) {
        val array = JSONArray()
        for (item in items) {
            array.put(item.toJson())
        }
        prefs.edit().putString(KEY_ITEMS, array.toString()).apply()
    }
}
