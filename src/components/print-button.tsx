"use client";

import { Button } from "@/components/ui/button";

// The browser's own print dialog saves a PDF.
export const PrintButton = () => (
  <Button variant="outline" onClick={() => window.print()}>
    Save as PDF
  </Button>
);
