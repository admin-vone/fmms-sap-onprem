/**
 * Shared props for the extracted feedback-form sections.
 *
 * `app/feedback/page.tsx` was a 1,802-line god file: ~270 lines of state/handlers followed by a
 * ~1,490-line return holding 16 numbered survey-section Cards. Each section is now its own module
 * here (P8 god-file split), rendered verbatim and wired through this prop bundle — zero visual change.
 */
import type { FeedbackFormData } from "@/types/feedback"

export interface FeedbackSectionProps {
  formData: Partial<FeedbackFormData>
  handleInputChange: (field: string, value: any) => void
  handleCheckboxChange: (field: string, checked: boolean) => void
}

/** Section 1 additionally toggles the multi-select `industryType`. */
export interface CompanyInfoSectionProps extends FeedbackSectionProps {
  handleIndustryTypeChange: (type: string, checked: boolean) => void
}
// (Section 14 toggles `deploymentType` inline via handleInputChange — no extra handler needed.)
