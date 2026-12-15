import { useNavigate, useSearch } from "@tanstack/react-router";
import { ListFilter, X } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useDebouncedCallback } from "use-debounce";

import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { useHotkey } from "@/hooks/use-hotkey";
import { cn } from "@/lib/utils";

import { Button } from "../ui/button";

type TableSearchProps = {
  className?: string;
  placeholder?: string;
  shape?: "default" | "pill";
};

const DEBOUNCE_MS = 300;

export function TableSearch({
  className,
  placeholder = "Search…",
  shape = "default",
}: TableSearchProps) {
  const search = useSearch({ strict: false });

  const [inputValue, setInputValue] = useState(search.search ?? "");

  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  // `/` filters the current view, as the list footer advertises.
  useHotkey("/", () => inputRef.current?.focus());

  const debouncedSearch = useDebouncedCallback((searchValue: string) => {
    navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        page: 1,
        search: searchValue,
      }),
    });
  }, DEBOUNCE_MS);

  useEffect(() => {
    debouncedSearch.cancel();
    setInputValue(search.search ?? "");
  }, [debouncedSearch, search.search]);

  return (
    <InputGroup
      shape={shape}
      className={cn(
        "hover:border-muted-foreground/50 h-9 w-full sm:w-80",
        className
      )}
    >
      <InputGroupAddon>
        <ListFilter
          aria-hidden="true"
          className="text-muted-foreground size-4"
        />
      </InputGroupAddon>
      <InputGroupInput
        aria-label={placeholder.replace(/…$/u, "")}
        aria-keyshortcuts="/"
        onKeyDown={(event) => {
          if (
            event.key === "Escape" &&
            inputValue &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            event.stopPropagation();
            handleClear();
          }
        }}
        name="search"
        ref={inputRef}
        type="search"
        placeholder={placeholder}
        value={inputValue}
        onChange={handleSearch}
        // The browser's own clear button would sit beside ours.
        className="[&::-webkit-search-cancel-button]:appearance-none"
      />
      {inputValue ? (
        <InputGroupAddon align="inline-end">
          <Button
            onClick={handleClear}
            variant="ghost"
            aria-label="Clear search"
            size="icon-sm"
            className="rounded-lg"
          >
            <X className="size-4" />
          </Button>
        </InputGroupAddon>
      ) : (
        <InputGroupAddon align="inline-end" className="hidden md:flex">
          <Kbd aria-hidden="true">/</Kbd>
        </InputGroupAddon>
      )}
    </InputGroup>
  );

  function handleSearch(e: ChangeEvent<HTMLInputElement>) {
    setInputValue(e.target.value);
    debouncedSearch(e.target.value);
  }

  function handleClear() {
    debouncedSearch.cancel();
    inputRef.current?.focus();
    setInputValue("");
    navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        page: 1,
        search: "",
      }),
    });
  }
}
