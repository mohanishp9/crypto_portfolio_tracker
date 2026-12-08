import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

interface PrivacyContextType {
    isPrivacyMode: boolean;
    togglePrivacy: () => void;
    maskValue: (formattedValue: string) => string;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

const STORAGE_KEY = "cyphersight_privacy";

export const PrivacyProvider = ({ children }: { children: ReactNode }) => {
    const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(() => {
        try {
            return localStorage.getItem(STORAGE_KEY) === "true";
        } catch {
            return false;
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, String(isPrivacyMode));
        } catch {
            // Ignore storage errors
        }
    }, [isPrivacyMode]);

    const togglePrivacy = useCallback(() => {
        setIsPrivacyMode((prev) => !prev);
    }, []);

    // Keyboard shortcut: press 'H' (when not typing in an input) to toggle discreet mode
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target as HTMLElement | null;
            const tag = target?.tagName?.toLowerCase();
            if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
                return;
            }
            if (e.key === "h" || e.key === "H") {
                e.preventDefault();
                togglePrivacy();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [togglePrivacy]);

    const maskValue = useCallback(
        (formattedValue: string) => (isPrivacyMode ? "••••••" : formattedValue),
        [isPrivacyMode]
    );

    return (
        <PrivacyContext.Provider value={{ isPrivacyMode, togglePrivacy, maskValue }}>
            {children}
        </PrivacyContext.Provider>
    );
};

export const usePrivacy = () => {
    const context = useContext(PrivacyContext);
    if (!context) {
        throw new Error("usePrivacy must be used within a PrivacyProvider");
    }
    return context;
};
