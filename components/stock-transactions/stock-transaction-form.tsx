"use client";

import { DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { TransactionDetailsSection } from "@/components/stock-transactions/form-sections/transaction-details-section";
import { LocationInformationSection } from "@/components/stock-transactions/form-sections/location-information-section";
import { BasicTransactionInfoSection } from "@/components/stock-transactions/form-sections/basic-transaction-info-section";
import { AssetInformationSection } from "@/components/stock-transactions/form-sections/asset-information-section";
import { AdditionalInformationSection } from "@/components/stock-transactions/form-sections/additional-information-section";
import { ItemsSection } from "@/components/stock-transactions/form-sections/items-section";
import type { StockTransactionFormData } from "@/types/stock-transaction";
import { useStockTransactionForm } from "@/hooks/use-stock-transaction-form";
import { SapMirrorNotice } from "@/components/sap-parts/sap-mirror-notice";
import { useSapMirrored } from "@/hooks/use-sap-mirrored";

interface StockTransactionFormProps {
  initialData?: Partial<StockTransactionFormData>;
  onSubmit: (data: StockTransactionFormData) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export function StockTransactionForm({
  initialData,
  onSubmit,
  onCancel,
  isLoading = false,
}: StockTransactionFormProps) {
  const {
    form,
    handleSubmit,
    fields,
    addItem,
    removeItem,
    watchedTransactionType,
    watchedSourceDepartment,
    watchedRecipientType,
    watchedAssetId,
    isAutoFilledFromPart,
    isNewPart,
    togglePartMode,
    existingCategories,
    toggleNewCategoryInput,
    showNewCategoryInput,
    handleAddNewCategory,
    partSearchOpen,
    setPartSearchOpen,
    filteredParts,
    handlePartSelect,
    partSource,
    setPartSource,
    partSearch,
    setPartSearch,
    sapAvailable,
    handleQuantityChange,
    handleUnitCostChange,
    totalAmount,
    typeLabels,
    recipientSearchOpen,
    setRecipientSearchOpen,
    filteredEmployees,
    handleRecipientSelect,
    user,
    isLoadingDepartments,
    departmentsData,
    locations,
    assetSearchOpen,
    setAssetSearchOpen,
    filteredAssets,
    handleAssetSelect,
    isLoadingTickets,
    ticketSearchOpen,
    setTicketSearchOpen,
    filteredTickets,
    handleTicketSelect,
  } = useStockTransactionForm({ initialData, onSubmit });

  // Material codes of the parts currently chosen, for the OI-06 mirror check below.
  const watchedItems = form.watch("items");
  const mirroredMaterials = useSapMirrored(
    (watchedItems ?? []).map((item: any) => item?.materialCode).filter(Boolean),
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        {/* Basic Transaction Info */}
        <BasicTransactionInfoSection form={form} />

        {/* OI-06 soft warning. Renders nothing unless the type is one SAP never sees AND one of the
            chosen parts is actually mirrored, so non-SAP work is completely unaffected. */}
        <SapMirrorNotice
          isSapMirrored={mirroredMaterials.size > 0}
          transactionType={watchedTransactionType}
        />

        {/* Items Section - Moved to top for better UX */}
        <ItemsSection
          form={form}
          fields={fields}
          addItem={addItem}
          removeItem={removeItem}
          watchedTransactionType={watchedTransactionType}
          isAutoFilledFromPart={isAutoFilledFromPart}
          isNewPart={isNewPart}
          togglePartMode={togglePartMode}
          existingCategories={existingCategories}
          toggleNewCategoryInput={toggleNewCategoryInput}
          showNewCategoryInput={showNewCategoryInput}
          handleAddNewCategory={handleAddNewCategory}
          partSearchOpen={partSearchOpen}
          setPartSearchOpen={setPartSearchOpen}
          filteredParts={filteredParts}
          handlePartSelect={handlePartSelect}
          partSource={partSource}
          setPartSource={setPartSource}
          partSearch={partSearch}
          setPartSearch={setPartSearch}
          sapAvailable={sapAvailable}
          handleQuantityChange={handleQuantityChange}
          handleUnitCostChange={handleUnitCostChange}
          totalAmount={totalAmount}
        />

        {/* Transaction Details - Auto-filled fields */}
        <TransactionDetailsSection
          partSource={partSource}
          form={form}
          watchedTransactionType={watchedTransactionType}
          watchedRecipientType={watchedRecipientType}
          isAutoFilledFromPart={isAutoFilledFromPart}
          typeLabels={typeLabels}
          recipientSearchOpen={recipientSearchOpen}
          setRecipientSearchOpen={setRecipientSearchOpen}
          filteredEmployees={filteredEmployees}
          handleRecipientSelect={handleRecipientSelect}
        />

        {/* Location Information */}
        <LocationInformationSection
          form={form}
          user={user}
          watchedTransactionType={watchedTransactionType}
          watchedSourceDepartment={watchedSourceDepartment}
          typeLabels={typeLabels}
          isLoadingDepartments={isLoadingDepartments}
          departmentsData={departmentsData}
          locations={locations}
        />

        {/* Asset/Work Order Information (if applicable) */}
        {(watchedTransactionType === 'issue' || watchedRecipientType === 'asset') && (
          <AssetInformationSection
            form={form}
            assetSearchOpen={assetSearchOpen}
            setAssetSearchOpen={setAssetSearchOpen}
            filteredAssets={filteredAssets}
            handleAssetSelect={handleAssetSelect}
            watchedAssetId={watchedAssetId}
            isLoadingTickets={isLoadingTickets}
            ticketSearchOpen={ticketSearchOpen}
            setTicketSearchOpen={setTicketSearchOpen}
            filteredTickets={filteredTickets}
            handleTicketSelect={handleTicketSelect}
          />
        )}

        {/* Description and Notes */}
        <AdditionalInformationSection form={form} user={user} />

        {/* Form Actions */}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading 
              ? (initialData ? 'Updating...' : 'Creating...') 
              : (initialData ? 'Update Transaction' : 'Create Transaction')
            }
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
