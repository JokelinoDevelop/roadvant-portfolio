const ORGANIZATION_PICKER_SELECTOR = "[data-organization-picker-trigger]";

export function openOrganizationPicker() {
  document
    .querySelector<HTMLButtonElement>(ORGANIZATION_PICKER_SELECTOR)
    ?.click();
}
