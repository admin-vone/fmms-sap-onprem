import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** "Transaction Details" auto-filled fields. Extracted VERBATIM from stock-transaction-form.tsx (P8). */
interface TransactionDetailsSectionProps {
  form: any;
  watchedTransactionType: string;
  watchedRecipientType: string | undefined;
  isAutoFilledFromPart: boolean;
  /** SAP rows have no FMMS part record, so nothing auto-fills from them. Optional: absent = FMMS. */
  partSource?: 'fmms' | 'sap';
  typeLabels: any;
  recipientSearchOpen: boolean;
  setRecipientSearchOpen: (open: boolean) => void;
  filteredEmployees: any[];
  handleRecipientSelect: (recipient: any) => void;
}

export function TransactionDetailsSection({ form, watchedTransactionType, watchedRecipientType, isAutoFilledFromPart, typeLabels, recipientSearchOpen, setRecipientSearchOpen, filteredEmployees, handleRecipientSelect, partSource = 'fmms' }: TransactionDetailsSectionProps) {
  // Auto-fill only ever happens from an FMMS part record. With a SAP row there is nothing to fill
  // from, so the placeholders and hints must not promise it.
  const autoFillsFromPart = watchedTransactionType === 'issue' && partSource !== 'sap'
  // Only a SAP-sourced goods receipt posts a Reference to SAP, so only that combination marks the
  // vendor document as required. Mirrors the schema rule — do not let the two drift.
  const isSapReceipt = partSource === 'sap' && watchedTransactionType === 'receipt'
  return (
        <Card>
          <CardHeader>
            <CardTitle>Transaction Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Material Code */}
            <FormField
              control={form.control}
              name="materialCode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    Material Code (MC)
                    {watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value && (
                      <Badge variant="secondary" className="text-xs">Auto-filled</Badge>
                    )}
                  </FormLabel>
                  <FormControl>
                    <Input 
                      placeholder={autoFillsFromPart ? "Will auto-fill from part" : "Enter material code"} 
                      {...field}
                      className={watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value ? "bg-teal-50 dark:bg-teal-950" : ""}
                    />
                  </FormControl>
                  {autoFillsFromPart && !isAutoFilledFromPart && (
                    <p className="text-xs text-muted-foreground">💡 This will auto-fill when you select a part</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Purchase Order Number */}
            <FormField
              control={form.control}
              name="purchaseOrderNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    Purchase Order Number (PO)
                    {/* No leading space: this label is `flex items-center gap-2`, so the gap already
                        separates the asterisk. A space here renders as a double gap. */}
                    {isSapReceipt && <span className="text-destructive">*</span>}
                    {watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value && (
                      <Badge variant="secondary" className="text-xs">Auto-filled</Badge>
                    )}
                  </FormLabel>
                  <FormControl>
                    <Input 
                      placeholder={autoFillsFromPart ? "Will auto-fill from part" : "Enter PO number"} 
                      {...field}
                      className={watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value ? "bg-teal-50 dark:bg-teal-950" : ""}
                    />
                  </FormControl>
                  {autoFillsFromPart && !isAutoFilledFromPart && (
                    <p className="text-xs text-muted-foreground">💡 This will auto-fill when you select a part</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Vendor delivery note / invoice number — SAP's goods-receipt Reference */}
            <FormField
              control={form.control}
              name="referenceNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Vendor Delivery Note / Invoice No.
                    {isSapReceipt && <span className="text-destructive"> *</span>}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Delivery note or invoice number"
                      maxLength={16}
                      {...field}
                    />
                  </FormControl>
                  {isSapReceipt && (
                    <p className="text-xs text-muted-foreground">
                      Enter whichever document the vendor supplied. Maximum 16 characters.
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Vendor Name */}
            <FormField
              control={form.control}
              name="vendorName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    Vendor Name
                    {watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value && (
                      <Badge variant="secondary" className="text-xs">Auto-filled</Badge>
                    )}
                  </FormLabel>
                  <FormControl>
                    <Input 
                      placeholder={autoFillsFromPart ? "Will auto-fill from part" : "Enter vendor name"} 
                      {...field}
                      className={watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value ? "bg-teal-50 dark:bg-teal-950" : ""}
                    />
                  </FormControl>
                  {autoFillsFromPart && !isAutoFilledFromPart && (
                    <p className="text-xs text-muted-foreground">💡 This will auto-fill when you select a part</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Vendor Contact */}
            <FormField
              control={form.control}
              name="vendorContact"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    Vendor Contact
                    {watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value && (
                      <Badge variant="secondary" className="text-xs">Auto-filled</Badge>
                    )}
                  </FormLabel>
                  <FormControl>
                    <Input 
                      placeholder={autoFillsFromPart ? "Will auto-fill from part" : "Phone, email, or contact person"} 
                      {...field}
                      className={watchedTransactionType === 'issue' && isAutoFilledFromPart && field.value ? "bg-teal-50 dark:bg-teal-950" : ""}
                    />
                  </FormControl>
                  {autoFillsFromPart && !isAutoFilledFromPart && (
                    <p className="text-xs text-muted-foreground">💡 This will auto-fill when you select a part</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Supplier (for receipts) */}
            {typeLabels.showSupplier && (
              <FormField
                control={form.control}
                name="supplier"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Supplier
                      {watchedTransactionType === 'receipt' && <span className="text-destructive"> *</span>}
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="Enter supplier name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Recipient (for issues) */}
            {typeLabels.showRecipient && (
              <div className="space-y-2">
                <FormField
                  control={form.control}
                  name="recipientType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Recipient Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select recipient type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="employee">Employee</SelectItem>
                          <SelectItem value="department">Department</SelectItem>
                          <SelectItem value="work_order">Work Order</SelectItem>
                          <SelectItem value="asset">Asset</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="recipient"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Recipient
                        {watchedTransactionType === 'issue' && <span className="text-destructive"> *</span>}
                      </FormLabel>
                      {watchedRecipientType === 'employee' ? (
                        <Popover open={recipientSearchOpen} onOpenChange={setRecipientSearchOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value || "Select employee"}
                                <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] p-0">
                            <Command>
                              <CommandInput placeholder="Search employees..." />
                              <CommandEmpty>No employees found.</CommandEmpty>
                              <CommandGroup>
                                <ScrollArea className="h-[200px]">
                                  {filteredEmployees.map((employee) => (
                                    <CommandItem
                                      key={employee.id}
                                      onSelect={() => handleRecipientSelect(employee)}
                                    >
                                      <div className="flex flex-col">
                                        <span className="font-medium">{employee.name}</span>
                                        <span className="text-sm text-muted-foreground">
                                          {employee.role} - {employee.department}
                                        </span>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </ScrollArea>
                              </CommandGroup>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      ) : (
                        <FormControl>
                          <Input placeholder="Enter recipient name" {...field} />
                        </FormControl>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}
          </CardContent>
        </Card>
  );
}
