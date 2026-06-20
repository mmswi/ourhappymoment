// Explicit registration point for the worker. Importing a feature's event-handler / job module
// runs its subscribe()/defineJob() side effects, putting it in the registry the worker dispatches
// from. NO barrels — add one explicit import line per handler/job module as features land.
//
// Examples (added by their feature tasks):
//   import '@/features/rsvp/events/rsvp-submitted'
import '@/features/ai/events/ai-handlers'
import '@/features/ai/jobs/generate'
import '@/features/ai-prediction/events/prediction-handlers'
import '@/features/budget/events/budget-handlers'
import '@/features/gallery/events/gallery-handlers'
import '@/features/registry/events/registry-handlers'
import '@/features/guests/events/guest-changed'
import '@/features/rsvp/events/rsvp-changed'
import '@/features/website/events/website-handlers'
import '@/features/invitations/events/reminder-due'
import '@/features/messaging/jobs/send-message'
