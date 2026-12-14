// ─── Rule-Based Smart Partner Recommendation & Multi-Partner Allocation ───────
// Deterministic, transparent rule-based scoring engine (no AI API).
// Applies mandatory safety/eligibility filters before computing weighted
// scores and generating multi-partner allocation suggestions.
// ---------------------------------------------------------------------------

import { getSurplusBatchStatus, roundKg } from './donationStorage'
import { calculateHaversineKm } from './partnerDiscoveryService'

export const RECOMMENDATION_WEIGHTS = {
  distance: 0.30,
  capacity: 0.25,
  logistics: 0.20,
  history: 0.15,
  availability: 0.10,
}

// ── Compatibility & Eligibility Helpers ──────────────────────────────────────

function checkDietaryCompatibility(batchDietary, partnerRestrictions) {
  const rest = String(partnerRestrictions || '').trim().toLowerCase()
  const diet = String(batchDietary || '').trim().toLowerCase()
  if (!rest) return { ok: true, warning: null }

  if (
    (rest.includes('vegetarian only') || rest.includes('strict vegetarian') || rest.includes('pure veg')) &&
    (diet.includes('non-vegetarian') || diet.includes('eggitarian') || diet.includes('mixed'))
  ) {
    return {
      ok: false,
      reason: `Dietary incompatibility: batch is "${batchDietary}" while partner requires "${partnerRestrictions}".`,
    }
  }

  if (rest.includes('vegan only') && diet !== 'vegan') {
    return {
      ok: false,
      reason: `Dietary incompatibility: batch is "${batchDietary}" while partner requires Vegan only.`,
    }
  }

  return { ok: true, warning: null }
}

function checkAllergenCompatibility(batchAllergens, partnerAllergenLimits) {
  const limits = String(partnerAllergenLimits || '').trim().toLowerCase()
  const allergens = String(batchAllergens || '').trim().toLowerCase()
  if (!limits || !allergens || allergens === 'none') return { ok: true }

  const limitTokens = limits
    .replace(/no\s+/g, '')
    .split(/[,;/]+/)
    .map(s => s.trim())
    .filter(s => s.length >= 3)

  for (const token of limitTokens) {
    if (allergens.includes(token)) {
      return {
        ok: false,
        reason: `Allergen restriction conflict: batch contains "${token}" excluded by partner.`,
      }
    }
  }
  return { ok: true }
}

// ── Mandatory Filters + Weighted Scoring ─────────────────────────────────────

export function evaluatePartnerRecommendations({
  batch,
  partners = [],
  campusLocation = null,
  completedDonations = [],
  weights = RECOMMENDATION_WEIGHTS,
  now = new Date(),
}) {
  if (!batch) {
    return { eligible: [], excluded: [], batchStatus: 'None' }
  }

  const batchStatus = getSurplusBatchStatus(batch, batch.safetyAssessment, now)
  const batchEligible = batchStatus === 'Approved for Donation' && roundKg(batch.availableKg) > 0

  const eligible = []
  const excluded = []

  partners.forEach(partner => {
    const reasonsForExclusion = []

    if (!batchEligible) {
      reasonsForExclusion.push(`Surplus batch is not eligible (${batchStatus}).`)
    }
    if (partner.verificationStatus !== 'Verified' || !partner.isActive) {
      reasonsForExclusion.push(`Partner status is "${partner.verificationStatus}" (must be Verified & active).`)
    }
    if (!Number.isFinite(Number(partner.capacityEstimateKg)) || Number(partner.capacityEstimateKg) <= 0) {
      reasonsForExclusion.push('No confirmed acceptance capacity (kg) recorded.')
    }

    const dietCheck = checkDietaryCompatibility(batch.dietaryClassification, partner.dietaryRestrictions)
    if (!dietCheck.ok) reasonsForExclusion.push(dietCheck.reason)

    const allergenCheck = checkAllergenCompatibility(batch.allergens, partner.allergenLimitations)
    if (!allergenCheck.ok) reasonsForExclusion.push(allergenCheck.reason)

    if (!partner.pickupAvailable && !String(partner.deliveryRequirements || '').trim()) {
      reasonsForExclusion.push('Pickup is unavailable and no delivery arrangement is specified.')
    }

    if (reasonsForExclusion.length > 0) {
      excluded.push({
        partner,
        exclusionReasons: reasonsForExclusion,
      })
      return
    }

    // ── Compute Normalized Factor Scores (0–100) ─────────────────────────
    const warnings = []
    const recommendationReasons = []

    if (!Array.isArray(partner.acceptedFoodTypes) || partner.acceptedFoodTypes.length === 0) {
      warnings.push('Accepted food categories not explicitly listed; confirm manually before dispatch.')
    }

    // 1. Distance (30%)
    const distKm = calculateHaversineKm(
      campusLocation?.latitude,
      campusLocation?.longitude,
      partner.latitude,
      partner.longitude
    )
    let distanceScore = 50
    if (distKm !== null) {
      distanceScore = Math.max(10, Math.round(100 - Math.min(20, distKm) * 4.5))
      recommendationReasons.push(`Approx. ${distKm} km straight-line distance`)
    } else {
      warnings.push('Partner coordinates missing; neutral distance score applied.')
    }

    // 2. Confirmed Acceptance Capacity (25%)
    const cap = Number(partner.capacityEstimateKg)
    const avail = Math.max(0.1, roundKg(batch.availableKg))
    const capacityScore = Math.min(100, Math.round((cap / avail) * 100))
    recommendationReasons.push(`Confirmed capacity: ${cap} kg`)

    // 3. Pickup / Delivery Feasibility (20%)
    const logisticsScore = partner.pickupAvailable ? 100 : 70
    recommendationReasons.push(
      partner.pickupAvailable ? 'Partner pickup available' : `Delivery required (${partner.deliveryRequirements})`
    )

    // 4. Previous Successful Donations (15%) — neutral 50 for newly verified partners
    const successCount = completedDonations.filter(d => d.partnerId === partner.id).length
    const historyScore = successCount === 0 ? 50 : Math.min(100, 60 + successCount * 10)
    if (successCount > 0) {
      recommendationReasons.push(`${successCount} completed prior donation(s)`)
    } else {
      recommendationReasons.push('Newly verified partner (neutral history baseline)')
    }

    // 5. Current Availability (10%)
    const availabilityScore = partner.verificationStatus === 'Verified' && partner.isActive ? 100 : 0

    const overallScore = Math.round(
      distanceScore * weights.distance +
        capacityScore * weights.capacity +
        logisticsScore * weights.logistics +
        historyScore * weights.history +
        availabilityScore * weights.availability
    )

    const maxAllocatableKg = roundKg(Math.min(cap, batch.availableKg))

    eligible.push({
      partner,
      distanceKm: distKm,
      overallScore,
      factorScores: {
        distanceScore,
        capacityScore,
        logisticsScore,
        historyScore,
        availabilityScore,
      },
      recommendationReasons,
      maxAllocatableKg,
      warnings,
      scoreLabel: 'Rule-based match score (not a probability of successful delivery)',
    })
  })

  eligible.sort((a, b) => b.overallScore - a.overallScore)

  return { eligible, excluded, batchStatus }
}

// ── Multi-Partner Allocation Suggestion Builder ──────────────────────────────

export function generateMultiPartnerAllocationSuggestion({
  batch,
  eligibleRecommendations = [],
}) {
  if (!batch || !Array.isArray(eligibleRecommendations) || eligibleRecommendations.length === 0) {
    return {
      allocations: [],
      totalSuggestedKg: 0,
      unallocatedKg: roundKg(batch?.availableKg || 0),
    }
  }

  // Track remaining available kg per item
  const remainingByItem = batch.items.map(it => ({
    itemId: it.itemId,
    name: it.name,
    dietaryType: it.dietaryType,
    allergens: it.allergens,
    remainingKg: roundKg(it.availableKg),
  }))

  const allocations = []
  let totalSuggestedKg = 0

  for (const rec of eligibleRecommendations) {
    let partnerRemainingCap = roundKg(rec.partner.capacityEstimateKg)
    if (partnerRemainingCap <= 0) continue

    const itemAllocations = []
    let partnerTotal = 0

    for (const item of remainingByItem) {
      if (item.remainingKg <= 0 || partnerRemainingCap <= 0) continue
      const dietOk = checkDietaryCompatibility(item.dietaryType, rec.partner.dietaryRestrictions).ok
      const allergenOk = checkAllergenCompatibility(item.allergens, rec.partner.allergenLimitations).ok
      if (!dietOk || !allergenOk) continue

      const take = roundKg(Math.min(item.remainingKg, partnerRemainingCap))
      if (take > 0) {
        item.remainingKg = roundKg(item.remainingKg - take)
        partnerRemainingCap = roundKg(partnerRemainingCap - take)
        partnerTotal = roundKg(partnerTotal + take)
        itemAllocations.push({
          itemId: item.itemId,
          name: item.name,
          quantityKg: take,
        })
      }
    }

    if (partnerTotal > 0) {
      totalSuggestedKg = roundKg(totalSuggestedKg + partnerTotal)
      allocations.push({
        partnerId: rec.partner.id,
        partnerName: rec.partner.name,
        partnerCategory: rec.partner.category,
        overallScore: rec.overallScore,
        capacityEstimateKg: rec.partner.capacityEstimateKg,
        totalKg: partnerTotal,
        items: itemAllocations,
      })
    }
  }

  const unallocatedKg = roundKg(
    remainingByItem.reduce((s, it) => s + it.remainingKg, 0)
  )

  return {
    allocations,
    totalSuggestedKg,
    unallocatedKg,
  }
}
