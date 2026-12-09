// client/src/components/ESB/TrackESB.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { esbAPI } from "../../services/esbAPI";
import AppbarComponent from "../AppbarComponent";
import { useAuth } from "../../context/AuthContext";
import CustomAutocomplete from "../common/CustomAutocomplete";
import "../../styles/ESB.scss";

const TrackESB = () => {
  const { userData } = useAuth();
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [filters, setFilters] = useState({
    status: "",
    bookNo: "",
    containerNo: "",
    page: 1,
    limit: 10,
  });

  const [pagination, setPagination] = useState({
    total: 0,
    pages: 1,
    page: 1,
  });

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [amendModalOpen, setAmendModalOpen] = useState(false);
  const [amendmentRemarks, setAmendmentRemarks] = useState("");
  const [amendLoading, setAmendLoading] = useState(false);
  const [statusLoadingId, setStatusLoadingId] = useState(null);

  const fetchRequests = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await esbAPI.getRequests(filters);
      const dataObj = res.data?.requests ? res.data : (res.data?.data || res.data);
      if (dataObj && (dataObj.requests || Array.isArray(dataObj))) {
        setRequests(dataObj.requests || (Array.isArray(dataObj) ? dataObj : []));
        setPagination(
          dataObj.pagination || { total: 0, pages: 1, page: 1 }
        );
      }
    } catch (err) {
      setError(err.message || "Failed to fetch e-SB requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [filters.page, filters.status, filters.bookNo, filters.containerNo]);

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
      ...(field !== "page" ? { page: 1 } : {}),
    }));
  };

  const handleRefreshStatus = async (reqItem) => {
    setStatusLoadingId(reqItem._id);
    setError("");
    setSuccess("");
    try {
      const res = await esbAPI.getESBStatus({
        _id: reqItem._id,
        bookNo: reqItem.bookNo,
        bnfCode: reqItem.bnfCode,
        pyrCode: reqItem.pyrCode || userData?.pyrCode || "ODeX/MH/SHP/2503/00019",
        gatewayLocCode: reqItem.gatewayLocCode || reqItem.locCode || "INNSA1",
      });

      const updatedStatus = res.data?.updatedStatus || res.data?.data?.iEgmRequestVo?.status || "SUCCESS";
      setSuccess(
        `Live status refreshed for Booking #${reqItem.bookNo}: ${updatedStatus}`
      );
      fetchRequests();
    } catch (err) {
      setError(err.message || "Failed to check status with ODeX.");
    } finally {
      setStatusLoadingId(null);
    }
  };

  const handleOpenAmendment = (reqItem) => {
    setSelectedRequest(reqItem);
    setAmendmentRemarks(`Updating Shipping Bill details for ${reqItem.bookNo}`);
    setAmendModalOpen(true);
  };

  const handleConfirmAmendment = async () => {
    if (!selectedRequest) return;
    setAmendLoading(true);
    setError("");
    setSuccess("");
    try {
      const res = await esbAPI.amendESB({
        ...selectedRequest,
        _id: selectedRequest._id,
        odexRefNo: selectedRequest.odexRefNo || "ODEX_TEMP_REF",
        bookNo: selectedRequest.bookNo,
        pyrCode: selectedRequest.pyrCode || userData?.pyrCode || "ODeX/MH/SHP/2503/00019",
        bnfCode: selectedRequest.bnfCode,
        remarks: amendmentRemarks || `Updating Shipping Bill details for ${selectedRequest.bookNo}`,
      });

      const resData = res.data?.data || res.data || {};
      if (resData.business_validation === "FAIL" || resData.schema_validation === "FAIL") {
        const reason = resData.business_validations || resData.responseMessage || "Validation failed at ODeX";
        setError(`Amendment Error: ${reason}`);
      } else {
        setSuccess(`Shipping Bill Amendment request sent to ODeX for Booking #${selectedRequest.bookNo}!`);
      }

      setAmendModalOpen(false);
      fetchRequests();
    } catch (err) {
      setError(err.message || "Failed to submit Shipping Bill amendment.");
    } finally {
      setAmendLoading(false);
    }
  };

  const renderBadge = (status) => {
    const s = (status || "PENDING").toUpperCase();
    let badgeClass = "badge-blue";
    if (s.includes("VERIFIED") || s.includes("CONFIRMED")) badgeClass = "badge-green";
    if (s.includes("REJECTED") || s.includes("FAILED")) badgeClass = "badge-red";
    if (s.includes("AMENDMENT")) badgeClass = "badge-orange";

    return <span className={`badge ${badgeClass}`}>{s}</span>;
  };

  return (
    <div className="esb-page">
      <AppbarComponent />

      {/* Header Banner */}
      <div className="esb-header-banner">
        <div className="banner-title">
          <h1>Track e-SB Requests</h1>
          <p>View history, refresh live ODeX status, and issue Shipping Bill amendments</p>
        </div>

        <div className="banner-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate("/esb")}
          >
            + Create New e-SB
          </button>
        </div>
      </div>

      {/* Filter Section */}
      <div className="esb-panel">
        <div className="panel-header">
          <span>Search & Filter Declarations</span>
        </div>

        <div className="header-form-grid" style={{ padding: "0.5rem 0" }}>
          <div className="form-group">
            <label>Booking No.</label>
            <input
              type="text"
              className="form-control"
              placeholder="Search Booking No..."
              value={filters.bookNo}
              onChange={(e) => handleFilterChange("bookNo", e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Container No.</label>
            <input
              type="text"
              className="form-control"
              placeholder="Search Container No..."
              value={filters.containerNo}
              onChange={(e) => handleFilterChange("containerNo", e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Status</label>
            <CustomAutocomplete
              variant="boxed"
              options={[
                { value: "", label: "All Statuses" },
                { value: "SAVED", label: "SAVED (Draft)" },
                { value: "SUBMITTED", label: "SUBMITTED" },
                { value: "FAILED", label: "FAILED" },
                { value: "VERIFIED", label: "VERIFIED" },
                { value: "CONFIRMED", label: "CONFIRMED" },
                { value: "REJECTED", label: "REJECTED" },
                { value: "AMENDMENT REQUESTED", label: "AMENDMENT REQUESTED" },
              ]}
              value={filters.status}
              onChange={(val) => handleFilterChange("status", val)}
              placeholder="All Statuses"
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setFilters({ status: "", bookNo: "", containerNo: "", page: 1, limit: 10 })}
          >
            Clear Filters
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={fetchRequests}
          >
            Apply Filter
          </button>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setError("")}>
            &times;
          </button>
        </div>
      )}
      {success && (
        <div className="alert alert-success">
          <span>{success}</span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setSuccess("")}>
            &times;
          </button>
        </div>
      )}

      {/* Requests Table */}
      <div className="esb-panel">
        <div className="table-responsive">
          <table className="esb-table">
            <thead>
              <tr>
                <th>Submitted Date</th>
                <th>ODeX Ref No</th>
                <th>Booking No / BL</th>
                <th>Line</th>
                <th>Vessel / Via</th>
                <th>Containers</th>
                <th>Status</th>
                <th style={{ textAlign: "center" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "2rem" }}>
                    Loading e-SB requests...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "2rem" }}>
                    No e-SB declarations found matching criteria.
                  </td>
                </tr>
              ) : (
                requests.map((req) => (
                  <tr key={req._id}>
                    <td>{new Date(req.createdAt).toLocaleDateString()}</td>
                    <td>
                      <strong style={{ color: req.odexRefNo ? "#1e3a8a" : "#64748b" }}>
                        {req.odexRefNo || "Pending Ref"}
                      </strong>
                    </td>
                    <td>
                      <div><strong>{req.bookNo}</strong></div>
                      <small style={{ color: "#64748b" }}>BL: {req.blNo}</small>
                    </td>
                    <td>{req.bnfCode}</td>
                    <td>
                      {req.vesselNm} / {req.viaNo}
                    </td>
                    <td>
                      {(req.egmRequestcntnrVoList || req.containers || []).length} cntr(s)
                    </td>
                    <td>{renderBadge(req.status)}</td>
                    <td style={{ textAlign: "center" }}>
                      <div style={{ display: "flex", gap: "0.35rem", justifyContent: "center", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          title="View Details"
                          onClick={() => {
                            setSelectedRequest(req);
                            setViewModalOpen(true);
                          }}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Refresh ODeX Status"
                          disabled={statusLoadingId === req._id}
                          onClick={() => handleRefreshStatus(req)}
                        >
                          {statusLoadingId === req._id ? "Checking..." : "Status"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          title="Edit Full Form"
                          onClick={() => navigate("/esb", { state: { editData: req } })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-warning btn-sm"
                          title="Submit Amendment API to ODeX"
                          onClick={() => handleOpenAmendment(req)}
                        >
                          Amend
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.pages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginTop: "1rem" }}>
            <button
              className="btn btn-outline btn-sm"
              disabled={filters.page <= 1}
              onClick={() => handleFilterChange("page", filters.page - 1)}
            >
              Previous
            </button>
            <span style={{ alignSelf: "center", fontSize: "13px" }}>
              Page {filters.page} of {pagination.pages}
            </span>
            <button
              className="btn btn-outline btn-sm"
              disabled={filters.page >= pagination.pages}
              onClick={() => handleFilterChange("page", filters.page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* View Details Modal */}
      {viewModalOpen && selectedRequest && (
        <div className="modal-overlay" onClick={() => setViewModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "750px" }}>
            <div className="modal-header">
              <h3>e-SB Declaration Details: {selectedRequest.bookNo}</h3>
              <button className="close-btn" onClick={() => setViewModalOpen(false)}>
                &times;
              </button>
            </div>
            <div className="modal-body" style={{ maxHeight: "75vh", overflowY: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", marginBottom: "1rem" }}>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>CURRENT STATUS</small>
                  <div>{renderBadge(selectedRequest.status)}</div>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>ODeX REF NO</small>
                  <strong style={{ color: "#1e3a8a" }}>{selectedRequest.odexRefNo || "PENDING"}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>SHIPPING LINE</small>
                  <strong>{selectedRequest.bnfCode}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>BOOKING NO</small>
                  <strong>{selectedRequest.bookNo}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>BL NO</small>
                  <strong>{selectedRequest.blNo}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>VESSEL / VIA</small>
                  <strong>{selectedRequest.vesselNm} / {selectedRequest.viaNo}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>SEA PORT CODE</small>
                  <strong>{selectedRequest.locCode || "-"}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>BOOKING ORIGIN</small>
                  <strong>{selectedRequest.icdLocCode || "-"}</strong>
                </div>
                <div>
                  <small style={{ color: "#64748b", display: "block" }}>SB PROCESSED LOCATION</small>
                  <strong>{selectedRequest.portOfSBFiled || "-"}</strong>
                </div>
              </div>

              {/* ODeX Response Error details if failed */}
              {selectedRequest.apiResponse && (selectedRequest.apiResponse.business_validation === "FAIL" || selectedRequest.status === "FAILED") && (
                <div style={{ background: "#fee2e2", border: "1px solid #ef4444", borderRadius: "4px", padding: "0.75rem", marginBottom: "1rem" }}>
                  <strong style={{ color: "#991b1b", display: "block", marginBottom: "0.25rem" }}>ODeX Rejection / Error Message:</strong>
                  <span style={{ color: "#7f1d1d", fontSize: "12.5px" }}>
                    {selectedRequest.apiResponse.business_validations || selectedRequest.apiResponse.responseMessage || JSON.stringify(selectedRequest.apiResponse)}
                  </span>
                </div>
              )}

              <h4 style={{ margin: "1rem 0 0.5rem 0", color: "#1e3a8a" }}>
                Containers ({(selectedRequest.egmRequestcntnrVoList || selectedRequest.containers || []).length})
              </h4>
              <div className="table-responsive">
                <table className="esb-table">
                  <thead>
                    <tr>
                      <th>Container No</th>
                      <th>SB No & Date</th>
                      <th>SB Type</th>
                      <th>Exporter</th>
                      <th>Gross Wt</th>
                      <th>Net Wt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedRequest.egmRequestcntnrVoList || selectedRequest.containers || []).map(
                      (cnt, idx) => (
                        <tr key={idx}>
                          <td><strong>{cnt.cntNo}</strong></td>
                          <td>{cnt.shipBillNo} ({cnt.shipBillDt})</td>
                          <td>{cnt.shipBillTp || "DFS"}</td>
                          <td>{cnt.exporterNm}</td>
                          <td>{cnt.grossWt} KG</td>
                          <td>{cnt.cargoWt} KG</td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setViewModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setViewModalOpen(false);
                  navigate("/esb", { state: { editData: selectedRequest } });
                }}
              >
                Edit in Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Amendment Modal */}
      {amendModalOpen && selectedRequest && (
        <div className="modal-overlay" onClick={() => setAmendModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "520px" }}>
            <div className="modal-header">
              <h3>Request Shipping Bill Amendment</h3>
              <button className="close-btn" onClick={() => setAmendModalOpen(false)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: "0 0 1rem 0", color: "#64748b" }}>
                Initiate a Shipping Bill Amendment request to ODeX for Booking #{selectedRequest.bookNo}.
              </p>
              <div className="form-group">
                <label>Amendment Reason / Remarks *</label>
                <textarea
                  rows={3}
                  className="form-control"
                  style={{ height: "auto", minHeight: "80px" }}
                  value={amendmentRemarks}
                  onChange={(e) => setAmendmentRemarks(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setAmendModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-warning"
                disabled={amendLoading || !amendmentRemarks.trim()}
                onClick={handleConfirmAmendment}
              >
                {amendLoading ? "Submitting..." : "Submit Amendment Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TrackESB;
