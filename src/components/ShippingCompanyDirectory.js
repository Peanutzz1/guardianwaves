import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, query, orderBy, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import archiveService from '../services/archiveService';
import '../styles/shipping-company-directory.css';
import AdminMenu from './admin/AdminMenu';

const ShippingCompanyDirectory = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCompanies();
  }, [user]);

  const fetchCompanies = async () => {
    try {
      setLoading(true);
      
      // Check if companies exist in database
      const companiesRef = collection(db, 'shippingCompanies');
      const q = query(companiesRef, orderBy('name', 'asc'));
      const snapshot = await getDocs(q);
      
      let companiesData = snapshot.docs
        .filter(doc => !doc.data().isSoftDeleted) // Filter out soft-deleted companies
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

      // If no companies in database, use the predefined list
      if (companiesData.length === 0) {
        companiesData = getPredefinedShippingCompanies();
      }
      
      setCompanies(companiesData);
    } catch (error) {
      console.error('Error fetching companies:', error);
      // Fallback to predefined list if database error
      setCompanies(getPredefinedShippingCompanies());
    } finally {
      setLoading(false);
    }
  };

  const getPredefinedShippingCompanies = () => {
    return [
      { id: '1', name: '3F LIGHT CARGO TRANSPORT CORP', code: '3FLIGHTCARGO' },
      { id: '2', name: 'AGRO BULK MARINE CORPORATION', code: 'AGROBULK' },
      { id: '3', name: 'ALESON SHIPPING LINES', code: 'ALESON' },
      { id: '4', name: 'AL-HILAL INTERNATIONAL SHIPPING CORPORATION', code: 'AL-HILAL' },
      { id: '5', name: 'ALJON CARGO SHIPPING INC', code: 'ALJON' },
      { id: '6', name: 'ALL ISLAND BARGE CORP', code: 'ALLISLAND' },
      { id: '7', name: 'AMPARO SHIPPING CORPORATION', code: 'AMPARO' },
      { id: '8', name: 'APO CEMENT CORP', code: 'APO' },
      { id: '9', name: 'ARCHIPELAGO CHARTER CARRIERS INC', code: 'ARCHIPELAGO' },
      { id: '10', name: 'ASIAN SHIPPING CORP', code: 'ASIAN' },
      { id: '11', name: 'ASIANA SEALINES INC', code: 'ASIANA' },
      { id: '12', name: 'AVEGA BROS INTEGRATED SHIPPING CORP', code: 'AVEGA' },
      { id: '13', name: 'BACOLOD TWINSTAR SHIPPING CORP', code: 'TWINSTAR' },
      { id: '14', name: 'BNR CONSTRUCTION AND DEVELOPMENT CORPORATION', code: 'BNR' },
      { id: '15', name: 'CANDANO SHIPPING LINES INC', code: 'CANDANO' },
      { id: '16', name: 'CELESTIAL COCOPALM CARRIER CORPORATION', code: 'CELESTIAL' },
      { id: '17', name: 'CMK STAR SHIPPING CORPORATION', code: 'CMKSTAR' },
      { id: '18', name: 'CONCRETE SOLUTIONS INC', code: 'CONCRETE' },
      { id: '19', name: 'CSK SHIPPING LINES', code: 'CSK' },
      { id: '20', name: 'COKALIONG SHIPPING LINES INC', code: 'COKALIONG' },
      { id: '21', name: 'EASTERN ISLAND SHIPPING CORPORATION', code: 'EASTERNISLAND' },
      { id: '22', name: 'EASTERNWIND LINE INC', code: 'EASTERNWIND' },
      { id: '23', name: 'EFG SHIPPING INC', code: 'EFG' },
      { id: '24', name: 'EVA SHIPPING CORPORATION', code: 'EVA' },
      { id: '25', name: 'EVARISTO SHIPPING LINES', code: 'EVARISTO' },
      { id: '26', name: 'EVERWIN PACIFIC SHIPPING CORP', code: 'EVERWIN' },
      { id: '27', name: 'FASTGUYS LOGISTIC CORPORATION', code: 'FASTGUYS' },
      { id: '28', name: 'FORTUNE SEA CARRIER INCORPORATED', code: 'FORTUNESEA' },
      { id: '29', name: 'FORTUNE STAR SHIPPING', code: 'FORTUNESTAR' },
      { id: '30', name: 'GCL SHIPPING LINES', code: 'GCL' },
      { id: '31', name: 'GOLDEN ISLANDER MARITIME INC', code: 'GOLDENISLANDER' },
      { id: '32', name: 'GOLDEN LINES INC', code: 'GOLDEN' },
      { id: '33', name: 'GOLDEN STAR MANING & SHIP MANAGEMENT CORP', code: 'GOLDENSTARMANING' },
      { id: '34', name: 'GOLDSTAR SHIPPING LINES INC', code: 'GOLDSTAR' },
      { id: '35', name: 'GY SHIPPING', code: 'GY' },
      { id: '36', name: 'HAMAKO VENTURES INC', code: 'HAMAKO' },
      { id: '37', name: 'HOSANNA SHIPPING CORP', code: 'HOSANNA' },
      { id: '38', name: 'INDUSTRY MOVERS CORPORATION', code: 'INDUSTRYMOVERS' },
      { id: '39', name: 'INVESTWELL SHIPPING CORPORATION', code: 'INVESTWELL' },
      { id: '40', name: 'ISAJ SEA TRANSPORT CORP', code: 'ISAJ' },
      { id: '41', name: 'ISLAND SHIPPING CORPORATION', code: 'ISLANDSHIPPING' },
      { id: '42', name: 'JEHAN SHIPPING CORP', code: 'JEHAN' },
      { id: '43', name: 'JVP LINES INC', code: 'JVP' },
      { id: '44', name: 'KEY WEST SHIPPING LINE CORP', code: 'KEYWEST' },
      { id: '45', name: 'KHERI LINES INC', code: 'KHERI' },
      { id: '46', name: 'KPK SHIPPING LINES', code: 'KPK' },
      { id: '47', name: 'LANDING CRAFT TRANSPORT INC', code: 'LANDINGCRAFT' },
      { id: '48', name: 'LD SHIPPING LINE', code: 'LD' },
      { id: '49', name: 'LEECHAMPS SHIPPING CORPORATION', code: 'LEECHAMPS' },
      { id: '50', name: 'LIRIO SHIPPING LINES INC', code: 'LIRIO' },
      { id: '51', name: 'LILYGENE SEA TRANSPORT', code: 'LILYGENE' },
      { id: '52', name: 'LIOK SHIPPING LINES CORP', code: 'LIOK' },
      { id: '53', name: 'MAC18 SHIPPING CO INC', code: 'MAC18' },
      { id: '54', name: 'MAGNOLIA SHIPPING CORP', code: 'MAGNOLIA' },
      { id: '55', name: 'MANFEL CARGO SHIPPING CORP', code: 'MANFEL' },
      { id: '56', name: 'MAYON DIAMOND VESSEL CORPORATION', code: 'MAYON' },
      { id: '57', name: 'MATADA SHIPPING LINES', code: 'MATADA' },
      { id: '58', name: 'MC PHIL MARU SHIPPING', code: 'MCPHILMARU' },
      { id: '59', name: 'MEDALLION TRANSPORT INC', code: 'MEDALLION' },
      { id: '60', name: 'MIROLA LOGISTICS CORP', code: 'MIROLA' },
      { id: '61', name: 'N & L CARGO SHIPPING CORP', code: 'N&LCARGO' },
      { id: '62', name: 'NAVIG8 SHIPPING CORPORATION', code: 'NAVIG8' },
      { id: '63', name: 'OCEAN TRANSPORT GROUP OF COMPANIES INC', code: 'OCEANTRANSPORT' },
      { id: '64', name: 'OROPHIL SHIPMANAGEMENT CORP', code: 'OROPHIL' },
      { id: '65', name: 'PAROS MARITIME INC', code: 'PAROS' },
      { id: '66', name: 'PHERWIN SHIPPING CORP', code: 'PHERWIN' },
      { id: '67', name: 'PHIL COMMERCIAL TRAMP SHIPPING CORP', code: 'PHILCOM' },
      { id: '68', name: 'PKS SHIPPING CO INC', code: 'PKS' },
      { id: '69', name: 'PORAQUE VINCENT T', code: 'PORAQUE' },
      { id: '70', name: 'PORMIDA PRIMO C/ CSL SHIPPING', code: 'PORMIDA' },
      { id: '71', name: 'PREMIUM MEGASTRUCTURES, INC.', code: 'PREMIUM' },
      { id: '72', name: 'PRIMARY TRIDENT SOLUTIONS INC', code: 'PRIMARY' },
      { id: '73', name: 'RKK SHIPPING LINES CO', code: 'RKK' },
      { id: '74', name: 'ROBLE SHIPPING INC', code: 'ROBLE' },
      { id: '75', name: 'SAM SOWAH SHIPPING CORP', code: 'SAMSOWAH' },
      { id: '76', name: 'SAN NICHOLAS LINES INC', code: 'SANNICHOLAS' },
      { id: '77', name: 'SEAFORD SHIPPING LINES INC', code: 'SEAFORD' },
      { id: '78', name: 'SEAMINE VENTURES CORP', code: 'SEAMINE' },
      { id: '79', name: 'SUN LINES', code: 'SUNLINES' },
      { id: '80', name: 'TAC SHIPPING CORP', code: 'TAC' },
      { id: '81', name: 'TALISAY SHIPPING LINES INC', code: 'TALISAY' },
      { id: '82', name: 'TEKTITE SHIPPING CORP', code: 'TEKTITE' },
      { id: '83', name: 'THERESIAN STARS SHIPPING LINES INC', code: 'THERESIAN' },
      { id: '84', name: 'UNIFIDE GLOBAL SHIPPING CORP', code: 'UNIFIDE' },
      { id: '85', name: 'UNILINK SHIPPING CORP', code: 'UNILINK' },
      { id: '86', name: 'VISAYAN INTER-ISLAND SHIPPING', code: 'VISAYANINTERISLAND' },
      { id: '87', name: 'WHALE SHIPPING CORP', code: 'WHALE' },
      { id: '88', name: 'WIN INDUSTRIAL NETWORK SHIPPING INC', code: 'WIN' }
    ];
  };

  const filteredCompanies = companies.filter(company =>
    company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    company.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleEdit = (company) => {
    // Navigate to edit page with company data
    navigate('/admin/shipping-companies/register', { 
      state: { 
        editMode: true, 
        companyData: company 
      } 
    });
  };

  const handleDelete = async (companyId) => {
    if (!user) {
      toast.error('You must be logged in to delete shipping companies');
      return;
    }

    const company = companies.find(c => c.id === companyId);
    if (!company) {
      toast.error('Shipping company not found');
      return;
    }

    const deletionReason = prompt(
      'Please provide a reason for deleting this shipping company (optional):\n\n' +
      `Company Name: ${company.name || company.companyName || 'Unknown'}\n` +
      `Company Code: ${company.code || company.registrationNumber || 'N/A'}`
    );

    if (!window.confirm('Are you sure you want to delete this shipping company?\n\nThis will archive the company and it can be recovered anytime.')) {
      return;
    }

    try {
      console.log(`🗑️ Soft deleting shipping company: ${companyId}`);

      // Archive the shipping company (soft delete)
      const adminInfo = {
        uid: user?.uid || user?.email || 'admin',
        email: user?.email || 'admin@guardianwaves.com',
        displayName: user?.displayName || user?.username || user?.email || 'Admin'
      };

      await archiveService.archiveEntity(
        'shippingCompanies',
        companyId,
        company,
        deletionReason || 'Deleted by admin',
        adminInfo,
        {
          companyName: company.name || company.companyName || 'Unknown',
          code: company.code || company.registrationNumber || 'N/A'
        }
      );

      toast.success('Shipping company archived successfully. Can be recovered anytime.');
      fetchCompanies(); // Refresh the companies list
    } catch (error) {
      console.error('Error archiving shipping company:', error);
      toast.error('Failed to archive shipping company: ' + error.message);
    }
  };


  if (loading) {
    return (
      <div className="shipping-directory-loading">
        <div className="loading-spinner"></div>
        <p>Loading shipping companies...</p>
      </div>
    );
  }

  return (
    <div className="shipping-company-container">
      <AdminMenu />
      {/* Sticky Header Container */}
      <div className="sticky-header-container">
        <div className="sticky-header-content">
          <div className="shipping-company-header">
            <h1>Shipping Companies Directory</h1>
            <p>Complete list of registered shipping companies and their codes</p>
          </div>

          <div className="shipping-company-controls">
            <div className="navigation-controls">
              <button
                className="register-new-btn"
                onClick={() => navigate('/admin/shipping-companies/register')}
              >
                <i className="fas fa-plus"></i>
                Register New Company
              </button>
            </div>

            <div className="search-and-stats">
              <div className="search-container">
                <input
                  type="text"
                  placeholder="Search shipping companies..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
                <i className="fas fa-search search-icon"></i>
                {searchTerm && (
                  <button
                    className="clear-search-btn"
                    onClick={() => setSearchTerm('')}
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
              
              <div className="company-stats">
                <span className="total-companies">
                  Total Companies: {filteredCompanies.length}
                </span>
              </div>
            </div>
            
          </div>
        </div>
      </div>

      {/* Scrollable Content Container */}
      <div className="scrollable-content">
        <div className="shipping-company-table-container">
          <table className="shipping-company-table">
            <thead>
              <tr>
                <th>SHIPPING COMPANY</th>
                <th>CODE</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredCompanies.map((company, index) => (
                <tr key={index}>
                  <td className="company-name">
                    {company.name}
                  </td>
                  <td className="company-code">
                    {company.code}
                  </td>
                  <td className="actions-col">
                    <div className="table-actions">
                      <button
                        className="table-edit-btn"
                        onClick={() => handleEdit(company)}
                        title="Edit Company"
                      >
                        <i className="fas fa-edit"></i>
                      </button>
                      <button
                        className="table-delete-btn"
                        onClick={() => handleDelete(company.id)}
                        title="Delete Company"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredCompanies.length === 0 && (
          <div className="no-results">
            <i className="fas fa-search"></i>
            <p>No shipping companies found matching your search.</p>
            <button
              className="register-first-btn"
              onClick={() => navigate('/admin/shipping-companies/register')}
            >
              Register First Company
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ShippingCompanyDirectory;
