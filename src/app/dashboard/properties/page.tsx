import { Plus } from "lucide-react";
import { propertyRows } from "@/lib/mock-data";

export default function PropertiesPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Properties</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">{propertyRows.length} listings</p>
        </div>
        <button type="button" className="btn-primary">
          <Plus className="h-4 w-4" />
          Add property
        </button>
      </div>

      <p className="rounded-lg bg-[color:var(--accent-soft)] px-3 py-2 text-sm text-[color:var(--accent-strong)]">
        Sample data. This page isn&apos;t connected to your account yet.
      </p>

      <div className="surface-panel overflow-x-auto p-0">
        <table className="data-table min-w-[760px]">
          <thead>
            <tr>
              <th>Property</th>
              <th>Locality</th>
              <th>Listing</th>
              <th>Type</th>
              <th className="text-right">Price</th>
              <th>Status</th>
              <th className="text-right">Leads</th>
            </tr>
          </thead>
          <tbody>
            {propertyRows.map((property) => (
              <tr key={property.title}>
                <td className="font-semibold">{property.title}</td>
                <td>{property.location}</td>
                <td className="text-[color:var(--muted-foreground)]">{property.listing}</td>
                <td>{property.type}</td>
                <td className="whitespace-nowrap text-right font-semibold">{property.price}</td>
                <td>
                  <span className="status-pill">{property.status}</span>
                </td>
                <td className="text-right">{property.leads}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
