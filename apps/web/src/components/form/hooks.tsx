import { createFormHook } from "@tanstack/react-form";

import { CheckboxField } from "./checkbox-field";
import { ComboboxField } from "./combobox-field";
import { fieldContext, formContext } from "./contexts";
import { PasswordField } from "./password-field";
import { SegmentedField } from "./segmented-field";
import { SelectField } from "./select-field";
import { SubmitButton } from "./submit-button";
import { SwitchField } from "./switch-field";
import { TextField } from "./text-field";
import { TextareaField } from "./textarea-field";

export const { useAppForm, withFieldGroup, withForm } = createFormHook({
  fieldComponents: {
    CheckboxField,
    ComboboxField,
    TextareaField,
    TextField,
    PasswordField,
    SegmentedField,
    SelectField,
    SwitchField,
  },
  formComponents: {
    SubmitButton,
  },
  fieldContext,
  formContext,
});
