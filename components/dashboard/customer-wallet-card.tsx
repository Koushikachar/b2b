import { HugeiconsIcon } from "@hugeicons/react";
import { Wallet01Icon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WalletChangeButton } from "@/components/dashboard/wallet-change-button";
import { formatDateTime, formatRupees } from "@/lib/format";
import type { CustomerWallet } from "@/lib/supplier/customer-queries";

/** One buyer's Direct2Hub wallet or Dropship credits: balance, add / remove and latest entries. */
export function CustomerWalletCard({
  buyerId,
  name,
  wallet,
  account = "wallet",
  own = false,
}: {
  buyerId: string;
  name: string;
  wallet: CustomerWallet;
  account?: "wallet" | "credits";
  /** The signed-in owner's own wallet: look only. */
  own?: boolean;
}) {
  return (
    <Card size="sm">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={Wallet01Icon} strokeWidth={2} className="size-5 text-primary" />
            {account === "credits" ? "Dropship credits" : "Direct2Hub wallet"}
          </CardTitle>
          <CardDescription>
            Balance <span className="text-base font-bold text-foreground tabular-nums">{formatRupees(wallet.balance)}</span>
          </CardDescription>
        </div>
        {own ? (
          <p className="text-xs text-muted-foreground">This is your own balance, so you can&apos;t change it.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <WalletChangeButton buyerId={buyerId} name={name} direction="credit" balance={wallet.balance} account={account} />
            <WalletChangeButton buyerId={buyerId} name={name} direction="debit" balance={wallet.balance} account={account} />
          </div>
        )}
      </CardHeader>
      <CardContent>
        {wallet.entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No entries yet.</p>
        ) : (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto" tabIndex={0} aria-label="Wallet entries">
            {wallet.entries.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="break-words">{entry.description}</p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {formatDateTime(entry.created_at)}
                    {entry.reason === "supplier_adjustment" ? (
                      <Badge variant="secondary">{entry.direction === "credit" ? "Added by you" : "Removed by you"}</Badge>
                    ) : null}
                  </p>
                </div>
                <span
                  className={
                    entry.direction === "credit"
                      ? "shrink-0 font-semibold text-success tabular-nums"
                      : "shrink-0 font-semibold text-destructive tabular-nums"
                  }
                >
                  {entry.direction === "credit" ? "+" : "−"}
                  {formatRupees(Number(entry.amount))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
