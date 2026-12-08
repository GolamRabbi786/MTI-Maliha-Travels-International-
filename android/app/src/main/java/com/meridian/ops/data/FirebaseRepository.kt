package com.meridian.ops.data

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.tasks.await

class FirebaseRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        FirebaseApp.getInstance(),
        "ai-studio-8637c516-d827-4fbe-8af1-7071ba0041dc"
    )
) {
    companion object {
        const val BOOTSTRAP_ADMIN_EMAIL = "mdharunorroshid2000786@gmail.com"
    }

    fun currentUser() = auth.currentUser

    suspend fun signIn(email: String, password: String): UserProfile {
        val res = auth.signInWithEmailAndPassword(email.trim(), password).await()
        val user = res.user ?: error("Authentication failed")
        return ensureUserProfile(user.uid, user.email.orEmpty(), user.displayName.orEmpty(), user.isEmailVerified)
    }

    suspend fun register(name: String, email: String, password: String): UserProfile {
        val res = auth.createUserWithEmailAndPassword(email.trim(), password).await()
        val user = res.user ?: error("Registration failed")
        if (name.isNotBlank()) {
            user.updateProfile(UserProfileChangeRequest.Builder().setDisplayName(name.trim()).build()).await()
        }
        return ensureUserProfile(user.uid, user.email.orEmpty(), name.trim(), user.isEmailVerified)
    }

    fun signOut() = auth.signOut()

    suspend fun ensureUserProfile(
        uid: String,
        email: String,
        displayName: String,
        emailVerified: Boolean
    ): UserProfile {
        val docRef = db.collection("users").document(uid)
        val snap = docRef.get().await()
        if (snap.exists()) {
            return snap.toObject(UserProfile::class.java) ?: UserProfile(uid = uid, email = email, displayName = displayName)
        }
        val isBootstrapAdmin = emailVerified && email.equals(BOOTSTRAP_ADMIN_EMAIL, ignoreCase = true)
        val role = if (isBootstrapAdmin) "admin" else "customer"
        val payload = hashMapOf(
            "uid" to uid,
            "email" to email.take(200),
            "displayName" to displayName.ifBlank { email.substringBefore("@") }.take(100),
            "phone" to "",
            "company" to "",
            "role" to role,
            "accountStatus" to "active",
            "avatarUrl" to "",
            "nationality" to "Bangladesh",
            "loyaltyPoints" to 120,
            "loyaltyTier" to "Bronze",
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        docRef.set(payload).await()
        if (isBootstrapAdmin) {
            db.collection("admins").document(uid).set(
                hashMapOf(
                    "uid" to uid,
                    "email" to email,
                    "grantedBy" to "bootstrap",
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }
        return UserProfile(uid = uid, email = email, displayName = displayName, role = role)
    }

    suspend fun fetchGlobalSettings(): BusinessSettings {
        val snap = db.collection("settings").document("global").get().await()
        return snap.toObject(BusinessSettings::class.java) ?: BusinessSettings()
    }

    suspend fun fetchActivePackages(): List<TravelPackage> {
        val snap = db.collection("packages")
            .whereEqualTo("active", true)
            .limit(50)
            .get()
            .await()
        return snap.toObjects(TravelPackage::class.java)
    }

    suspend fun fetchActivePromotions(): List<Promotion> {
        val snap = db.collection("promotions")
            .whereEqualTo("active", true)
            .limit(50)
            .get()
            .await()
        return snap.toObjects(Promotion::class.java)
    }

    suspend fun fetchActiveVisaCountries(): List<VisaCountry> {
        val snap = db.collection("visa_countries")
            .whereEqualTo("active", true)
            .limit(50)
            .get()
            .await()
        return snap.toObjects(VisaCountry::class.java)
    }

    suspend fun submitInquiry(inquiry: Inquiry): String {
        val id = "inq_${System.currentTimeMillis()}"
        val payload = hashMapOf(
            "id" to id,
            "userId" to inquiry.userId,
            "inquiryType" to inquiry.inquiryType,
            "name" to inquiry.name.take(100),
            "email" to inquiry.email.take(200),
            "phone" to inquiry.phone.take(32),
            "countryOrDestination" to inquiry.countryOrDestination.take(120),
            "message" to inquiry.message.take(1000),
            "status" to "new",
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        db.collection("inquiries").document(id).set(payload).await()
        return id
    }

    suspend fun fetchAllInquiriesAdmin(): List<Inquiry> {
        val snap = db.collection("inquiries")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(100)
            .get()
            .await()
        return snap.toObjects(Inquiry::class.java)
    }

    suspend fun updateInquiryStatusAdmin(id: String, status: String) {
        db.collection("inquiries").document(id).update(
            mapOf("status" to status, "updatedAt" to FieldValue.serverTimestamp())
        ).await()
    }

    suspend fun fetchUserBookings(uid: String): List<Booking> {
        val snap = db.collection("bookings")
            .whereEqualTo("userId", uid)
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(100)
            .get()
            .await()
        return snap.toObjects(Booking::class.java)
    }

    suspend fun fetchAllBookingsAdmin(): List<Booking> {
        val snap = db.collection("bookings")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(200)
            .get()
            .await()
        return snap.toObjects(Booking::class.java)
    }

    suspend fun fetchAllUsersAdmin(): List<UserProfile> {
        val snap = db.collection("users")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(200)
            .get()
            .await()
        return snap.toObjects(UserProfile::class.java)
    }

    suspend fun createBooking(booking: Booking): String {
        val id = "bk_${System.currentTimeMillis()}"
        val payload = hashMapOf(
            "id" to id,
            "bookingRef" to booking.bookingRef.take(32),
            "userId" to booking.userId,
            "customerName" to booking.customerName.take(100),
            "customerEmail" to booking.customerEmail.take(200),
            "customerPhone" to booking.customerPhone.take(32),
            "bookingType" to booking.bookingType,
            "title" to booking.title.take(180),
            "subtitle" to booking.subtitle.take(220),
            "origin" to booking.origin.take(80),
            "destination" to booking.destination.take(120),
            "checkInDate" to booking.checkInDate.take(32),
            "checkOutDate" to booking.checkOutDate.take(32),
            "travelersCount" to booking.travelersCount.coerceIn(1, 20),
            "baseAmount" to booking.baseAmount,
            "markupAmount" to booking.markupAmount,
            "taxAmount" to booking.taxAmount,
            "discountAmount" to booking.discountAmount,
            "totalAmount" to booking.totalAmount,
            "currency" to booking.currency.take(8),
            "provider" to booking.provider.take(60),
            "externalRef" to booking.externalRef.take(120),
            "promoCode" to booking.promoCode.take(40),
            "paymentMethod" to booking.paymentMethod.take(60),
            "addonsSummary" to booking.addonsSummary.take(240),
            "status" to booking.status,
            "paymentStatus" to booking.paymentStatus,
            "notes" to booking.notes.take(500),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        db.collection("bookings").document(id).set(payload).await()
        return id
    }

    suspend fun updateBookingStatusAdmin(bookingId: String, status: String, paymentStatus: String) {
        db.collection("bookings").document(bookingId).update(
            mapOf(
                "status" to status,
                "paymentStatus" to paymentStatus,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun updateUserRoleAdmin(target: UserProfile, newRole: String, actorUid: String) {
        db.collection("users").document(target.uid).update(
            mapOf(
                "role" to newRole,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
        val adminRef = db.collection("admins").document(target.uid)
        if (newRole == "admin") {
            adminRef.set(
                hashMapOf(
                    "uid" to target.uid,
                    "email" to target.email,
                    "grantedBy" to actorUid,
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
        } else if (target.uid != actorUid) {
            adminRef.delete().await()
        }
    }
}
