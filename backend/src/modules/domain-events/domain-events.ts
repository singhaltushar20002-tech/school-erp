/** Domain event types (`<area>.<event>`); stored as text. */
export const DOMAIN_EVENTS = {
  /**
   * A section's register was submitted or changed. Payload:
   * `AttendanceSubmittedEvent` (attendance module). Phase 1b sends the
   * absentee alerts from it, once per student and day.
   */
  ATTENDANCE_SUBMITTED: 'attendance.submitted',
  /**
   * A class's results were published. Payload: `resultDefinitionId`,
   * `academicYearId`, `classId`, `enrollmentIds`. M7 notifies guardians.
   */
  RESULTS_PUBLISHED: 'results.published',
  /** A fee payment was recorded (M7 confirms it to the guardian). */
  PAYMENT_RECEIVED: 'payment.received',
  /** An invoice reached a `fees.reminderDays` offset unpaid (M7 sends it). */
  FEES_DUE_REMINDER: 'fees.due_reminder',
  /**
   * A collection (trip, event, activity) opened. Payload: `collectionId`,
   * `title`, `amount`, `dueDate`, `optional`, `studentIds`. Families are told
   * to pay (or to join, when optional).
   */
  COLLECTION_OPENED: 'collection.opened',
  /**
   * Homework and study material. Payload: `studentIds`, `title`,
   * `subject`, plus `dueDate` (homework) or `kind` (material); a checked
   * hand-in has one `studentId`, `title` and `grade`. Families are told.
   */
  HOMEWORK_SET: 'homework.set',
  MATERIAL_POSTED: 'material.posted',
  HOMEWORK_CHECKED: 'homework.checked',
  /**
   * Quizzes. Published: `studentIds`, `title`, `subject`, `kind`,
   * `opensAt`, `closesAt`. Result: `studentId`, `title`, `score`, `total`.
   */
  QUIZ_PUBLISHED: 'quiz.published',
  QUIZ_RESULT: 'quiz.result',
  /**
   * School diary. Posted: `entryId`, `studentIds`, `title`, `author`,
   * `category`. Reply: `entryId`, `teacherId`, `studentId`, `title`,
   * `parent`.
   */
  DIARY_POSTED: 'diary.posted',
  DIARY_REPLY: 'diary.reply',
  OLYMPIAD_PUBLISHED: 'olympiad.published',
  OLYMPIAD_CANCELLED: 'olympiad.cancelled',
  /**
   * Canteen wallet events. Payload: `studentId`, `amount`, `balance`, plus
   * `items` (purchase) or `channel` (top-up). Families are told.
   */
  WALLET_TOPUP: 'wallet.topup',
  WALLET_PURCHASE: 'wallet.purchase',
  WALLET_LOW: 'wallet.low',
} as const;

export type DomainEventType =
  (typeof DOMAIN_EVENTS)[keyof typeof DOMAIN_EVENTS];
