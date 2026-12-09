import { useRef, useState } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../app/store";
import {
    useExportTransactionsMutation,
    useImportTransactionsMutation,
    useExportTaxReportMutation,
} from "../services/portfolioApi";
import type { TaxMethod } from "../types/portfolio.types";
import { convertExchangeCsvToNative, type CsvPreset } from "../utils/exchangeCsvParser";
import { Upload, Download, FileText, FileSpreadsheet, FileUp } from "lucide-react";

const ImportExportPanel = () => {
    const activePortfolioId = useSelector((state: RootState) => state.portfolio.activePortfolioId);
    const [csv, setCsv] = useState("");
    const [preset, setPreset] = useState<CsvPreset>("cyphersight");
    const [taxMethod, setTaxMethod] = useState<TaxMethod>("FIFO");
    const [taxYear, setTaxYear] = useState<string>("");
    const [message, setMessage] = useState<string | null>(null);
    const [isError, setIsError] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [exportTransactions, { isLoading: isExporting }] = useExportTransactionsMutation();
    const [exportTaxReport, { isLoading: isExportingTax }] = useExportTaxReportMutation();
    const [importTransactions, { isLoading: isImporting }] = useImportTransactionsMutation();

    const handleFileSelect = (file: File) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = String(e.target?.result ?? "");
            setCsv(text);
            setIsError(false);
            setMessage(`Loaded "${file.name}". Click Preview CSV to validate.`);
        };
        reader.readAsText(file);
    };

    const handleExport = async () => {
        try {
            const content = await exportTransactions(
                activePortfolioId !== "all" ? { portfolioId: activePortfolioId } : undefined
            ).unwrap();
            const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", "portfolio-transactions.csv");
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            setIsError(false);
            setMessage("Transactions exported successfully.");
        } catch {
            setIsError(true);
            setMessage("Failed to export transactions.");
        }
    };

    const handleTaxExport = async () => {
        try {
            const parsedYear = taxYear.trim() ? parseInt(taxYear.trim(), 10) : undefined;
            const content = await exportTaxReport({
                ...(parsedYear && !Number.isNaN(parsedYear) ? { year: parsedYear } : {}),
                method: taxMethod,
                ...(activePortfolioId !== "all" ? { portfolioId: activePortfolioId } : {}),
            }).unwrap();
            const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute(
                "download",
                `tax-report-${taxMethod.toLowerCase()}-${parsedYear || "all-years"}.csv`
            );
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            setIsError(false);
            setMessage(`${taxMethod} tax report exported successfully.`);
        } catch {
            setIsError(true);
            setMessage("Failed to export tax report.");
        }
    };

    const handleImport = async (previewOnly: boolean) => {
        try {
            const normalizedCsv = convertExchangeCsvToNative(csv, preset);
            const response = await importTransactions({
                csv: normalizedCsv,
                previewOnly,
                ...(activePortfolioId !== "all" ? { portfolioId: activePortfolioId } : {}),
            }).unwrap();
            setIsError(false);
            setMessage(
                previewOnly
                    ? `Preview ready: ${response.count ?? response.preview?.length ?? 0} rows validated.`
                    : `Imported ${response.count ?? 0} transactions successfully.`
            );
        } catch (err: unknown) {
            const error = err as { data?: { message?: string }; message?: string };
            setIsError(true);
            setMessage(error?.data?.message || error?.message || "Import failed. Check your CSV format.");
        }
    };

    return (
        <div
            className="p-6 bg-surface-secondary border border-border-primary rounded-sm shadow-sm"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleFileSelect(file);
            }}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-medium text-text-tertiary">Data Management</p>
                    <h3 className="font-semibold text-lg text-text-primary tracking-tight mt-2">
                        Import, Export &amp; Tax Reports
                    </h3>
                </div>

                <div className="flex items-center gap-2">
                    <select
                        aria-label="CSV Format Preset"
                        value={preset}
                        onChange={(e) => setPreset(e.target.value as CsvPreset)}
                        className="px-2.5 py-1.5 bg-surface-primary border border-border-primary rounded-sm text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                        <option value="cyphersight">CypherSight Native</option>
                        <option value="binance">Binance Spot CSV</option>
                        <option value="coinbase">Coinbase CSV</option>
                        <option value="kraken">Kraken CSV</option>
                    </select>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleFileSelect(file);
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-primary border border-border-primary hover:border-accent text-xs font-medium text-text-secondary hover:text-text-primary rounded-sm transition-colors"
                    >
                        <FileUp size={13} /> Upload .CSV
                    </button>
                </div>
            </div>

            <textarea
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                placeholder="Drop a .csv file here or paste CSV (Native: coinId,coinName,coinSymbol,type,quantity,price,fee,timestamp — or select Binance/Coinbase/Kraken preset above)"
                className="w-full min-h-[140px] mt-4 bg-surface-primary border border-border-primary rounded-sm text-text-primary font-mono text-xs p-4 focus:outline-none focus:border-accent transition-colors resize-y placeholder-text-tertiary"
            />

            <div className="flex flex-wrap items-center gap-3 mt-4">
                <button
                    type="button"
                    onClick={() => handleImport(true)}
                    disabled={!csv || isImporting}
                    className="flex items-center gap-2 px-3.5 py-2 bg-surface-tertiary border border-border-secondary text-text-secondary hover:text-text-primary rounded-sm text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <FileText size={14} /> Preview CSV
                </button>
                <button
                    type="button"
                    onClick={() => handleImport(false)}
                    disabled={!csv || isImporting}
                    className="flex items-center gap-2 px-3.5 py-2 bg-accent-subtle border border-accent/30 text-accent rounded-sm text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Upload size={14} /> Import CSV
                </button>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <button
                        type="button"
                        onClick={handleExport}
                        disabled={isExporting}
                        className="flex items-center gap-2 px-3.5 py-2 bg-surface-tertiary border border-border-secondary text-text-secondary hover:text-text-primary rounded-sm text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Download size={14} /> Backup CSV
                    </button>

                    <select
                        aria-label="Tax Accounting Method"
                        value={taxMethod}
                        onChange={(e) => setTaxMethod(e.target.value as TaxMethod)}
                        className="px-2.5 py-2 bg-surface-primary border border-border-primary rounded-sm text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                    >
                        <option value="FIFO">FIFO</option>
                        <option value="LIFO">LIFO</option>
                        <option value="AVG">Avg Cost</option>
                    </select>

                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="All Years"
                        value={taxYear}
                        onChange={(e) => setTaxYear(e.target.value.replace(/\D/g, ""))}
                        className="w-20 px-2.5 py-2 bg-surface-primary border border-border-primary rounded-sm text-xs font-mono text-text-primary placeholder-text-tertiary focus:outline-none focus:border-accent"
                    />

                    <button
                        type="button"
                        onClick={handleTaxExport}
                        disabled={isExportingTax}
                        className="flex items-center gap-2 px-3.5 py-2 bg-positive-subtle border border-positive/30 text-positive rounded-sm text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <FileSpreadsheet size={14} /> Tax Report
                    </button>
                </div>
            </div>

            {message && (
                <p
                    className={`mt-4 text-xs px-3 py-2 rounded border ${
                        isError
                            ? "bg-negative-subtle text-negative border-negative/20"
                            : "bg-positive-subtle text-positive border-positive/20"
                    }`}
                >
                    {message}
                </p>
            )}
        </div>
    );
};

export default ImportExportPanel;
