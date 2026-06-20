import 'server-only'
import { propertyOccupancy } from '@/features/accommodation/domain/occupancy'
import { listAccommodations } from '@/features/accommodation/server/queries'
import { getBudgetOverview } from '@/features/budget/server/queries'
import { getMenuSummary } from '@/features/menu/server/queries'
import { countSentMessages } from '@/features/messaging/server/queries'
import { getRsvpStats } from '@/features/rsvp/server/queries'
import { getWeddingVendorSummary } from '@/features/vendors/server/queries'

export type DashboardKpis = {
  invitedGuests: number
  confirmedGroups: number
  declinedGroups: number
  pendingGroups: number
  attendanceRate: number
  responseRate: number
  invitationsSent: number
  vendorRemainingMinor: number
  vendorOverdueMinor: number
  budgetPlannedMinor: number
  budgetActualMinor: number
  budgetRemainingMinor: number
  accommodationOccupancy: number
  mealCounts: { menuId: string; name: string; count: number }[]
  currency: string
}

// Composes each feature's own derived values (reuses the shared tally + cached aggregates). Fetched
// in parallel — no waterfalls. Rollup-job persistence + snapshots deferred (29 TODO).
export const getDashboard = async (weddingId: string, currency: string): Promise<DashboardKpis> => {
  const [stats, menu, vendorSummary, budget, accommodations, invitationsSent] = await Promise.all([
    getRsvpStats(weddingId),
    getMenuSummary(weddingId),
    getWeddingVendorSummary(weddingId),
    getBudgetOverview(weddingId),
    listAccommodations(weddingId),
    countSentMessages(weddingId),
  ])

  const vendorTotals = vendorSummary.find((s) => s.currency === currency) ??
    vendorSummary[0] ?? { remaining: 0, overdue: 0 }
  const occupancy = accommodations.reduce(
    (sum, a) =>
      sum +
      propertyOccupancy(
        a.accommodation.id,
        a.assignments.map((x) => ({
          roomId: x.roomId,
          accommodationId: x.accommodationId,
          occupancy: x.occupancy,
          guestGroupId: x.guestGroupId,
          overrideGroupId: x.guestId ? x.guestGroupId : null,
        })),
      ),
    0,
  )

  return {
    invitedGuests: stats.invitedGuests,
    confirmedGroups: stats.confirmedGroups,
    declinedGroups: stats.declinedGroups,
    pendingGroups: stats.pendingGroups,
    attendanceRate: stats.attendanceRate,
    responseRate: stats.responseRate,
    invitationsSent,
    vendorRemainingMinor: vendorTotals.remaining,
    vendorOverdueMinor: vendorTotals.overdue,
    budgetPlannedMinor: budget.overview.totalPlannedMinor,
    budgetActualMinor: budget.overview.totalActualMinor,
    budgetRemainingMinor: budget.overview.totalRemainingMinor,
    accommodationOccupancy: occupancy,
    mealCounts: menu.lines.map((l) => ({ menuId: l.menuId, name: l.name, count: l.count })),
    currency,
  }
}
