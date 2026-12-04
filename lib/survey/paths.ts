export const surveyBasePath = process.env.NEXT_PUBLIC_SURVEY_BASE_PATH ?? '';

export function surveyPath(path: string) {
  return surveyBasePath + path;
}
