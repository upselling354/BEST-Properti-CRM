import React from "react";
import { CRMProvider } from "./context/CRMContext";
import { Layout } from "./components/Layout";

export default function App() {
  return (
    <CRMProvider>
      <Layout />
    </CRMProvider>
  );
}
